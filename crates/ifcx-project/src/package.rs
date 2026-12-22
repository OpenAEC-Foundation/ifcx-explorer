use crate::{graph, FileRecord, Files, LoadedProject, Manifest, ProjectError, Result};
use ifcx_core::IfcxDocument;
use sha2::{Digest, Sha256};
use std::{
    collections::{BTreeMap, BTreeSet},
    io::{Cursor, Read, Write},
    path::Path,
};
use zip::{write::SimpleFileOptions, CompressionMethod, ZipArchive, ZipWriter};

const MAX_FILE: u64 = 128 * 1024 * 1024;
const MAX_TOTAL: u64 = 512 * 1024 * 1024;
const MAX_MANIFEST: u64 = 1024 * 1024;
const MAX_FILES: usize = 2048;
fn err(code: &str, message: impl Into<String>) -> ProjectError {
    ProjectError::new(code, message)
}
fn hash(bytes: &[u8]) -> String {
    format!("{:x}", Sha256::digest(bytes))
}
pub(crate) fn safe_path(path: &str) -> Result<()> {
    if path.is_empty()
        || path.contains(['\\', ':', '\0'])
        || path
            .split('/')
            .any(|s| s.is_empty() || s == "." || s == "..")
    {
        return Err(err("UNSAFE_PATH", format!("Unsafe package path: {path}")));
    }
    Ok(())
}
fn parse<T: serde::de::DeserializeOwned>(bytes: &[u8], where_: &str) -> Result<T> {
    serde_json::from_slice(bytes).map_err(|e| err("INVALID_JSON", format!("{where_}: {e}")))
}

pub fn load_files(files: Files) -> Result<LoadedProject> {
    load_files_with_document_observer(files, |_, _| {})
}

/// Observe the original typed parse after its byte/header checks. Observations
/// must not be published until the complete load returns successfully.
pub fn load_files_with_document_observer(
    files: Files,
    mut observe: impl FnMut(&FileRecord, &IfcxDocument),
) -> Result<LoadedProject> {
    if files.len() > MAX_FILES {
        return Err(err("PACKAGE_LIMIT", "Too many files"));
    }
    let manifest_bytes = files
        .get("manifest.json")
        .ok_or_else(|| err("MISSING_MANIFEST", "manifest.json is required"))?;
    if manifest_bytes.len() as u64 > MAX_MANIFEST {
        return Err(err("PACKAGE_LIMIT", "Manifest exceeds 1 MiB"));
    }
    let manifest: Manifest = parse(manifest_bytes, "manifest.json")?;
    if manifest.format != "openaec-ifcx-project" || manifest.version != "0.1" {
        return Err(err(
            "UNSUPPORTED_PACKAGE",
            "Expected openaec-ifcx-project version 0.1",
        ));
    }
    if manifest.project_id.trim().is_empty() || manifest.entrypoint.trim().is_empty() {
        return Err(err(
            "INVALID_MANIFEST",
            "Project ID and entrypoint must be nonempty",
        ));
    }
    for profile in &manifest.required_profiles {
        if ![
            "openaec-reference:0.1",
            "openaec-building:0.1",
            "ifcx-alpha",
        ]
        .contains(&profile.as_str())
        {
            return Err(err(
                "UNSUPPORTED_PROFILE",
                format!("Required profile {profile}"),
            ));
        }
    }
    let mut paths = BTreeSet::new();
    let mut documents = BTreeMap::new();
    let mut total = manifest_bytes.len() as u64;
    for item in &manifest.files {
        safe_path(&item.path)?;
        if item.path == "manifest.json" || !paths.insert(item.path.to_lowercase()) {
            return Err(err("DUPLICATE_PATH", &item.path));
        }
        let bytes = files
            .get(&item.path)
            .ok_or_else(|| err("MISSING_FILE", &item.path))?;
        total = total
            .checked_add(bytes.len() as u64)
            .ok_or_else(|| err("PACKAGE_LIMIT", "Size overflow"))?;
        if bytes.len() as u64 > MAX_FILE || total > MAX_TOTAL {
            return Err(err("PACKAGE_LIMIT", "Expanded file size limit exceeded"));
        }
        if hash(bytes) != item.sha256 {
            return Err(err("CHECKSUM_MISMATCH", &item.path));
        }
        let doc: IfcxDocument = parse(bytes, &item.path)?;
        if doc.header.id != item.id {
            return Err(err("DOCUMENT_ID_MISMATCH", &item.path));
        }
        if doc.header.ifcx_version != "ifcx_alpha" {
            return Err(err("UNSUPPORTED_IFCX_VERSION", &doc.header.ifcx_version));
        }
        observe(item, &doc);
        if documents.insert(item.id.clone(), doc).is_some() {
            return Err(err("DUPLICATE_DOCUMENT", &item.id));
        }
    }
    for path in files.keys() {
        if path != "manifest.json" && !manifest.files.iter().any(|f| &f.path == path) {
            return Err(err("UNLISTED_FILE", path));
        }
    }
    for doc in documents.values() {
        for import in &doc.imports {
            if let Some(integrity) = import.additional.get("integrity") {
                let digest = integrity
                    .as_str()
                    .and_then(|s| s.strip_prefix("sha256:"))
                    .ok_or_else(|| {
                        err(
                            "UNSUPPORTED_INTEGRITY",
                            "This experimental package accepts sha256:<hex> import integrity only",
                        )
                    })?;
                let target = manifest.files.iter().find(|f| f.id == import.uri);
                let actual = match target {
                    Some(target) => target.sha256.clone(),
                    // A stand-in only counts as the release itself when its bytes are.
                    None if graph::release_version(&import.uri).is_some() => {
                        let bundled: IfcxDocument = parse(graph::BUNDLED_RELEASE, "bundled release")?;
                        if bundled.header.id != import.uri {
                            continue;
                        }
                        hash(graph::BUNDLED_RELEASE)
                    }
                    None => return Err(err("MISSING_IMPORT", &import.uri)),
                };
                if digest != actual {
                    return Err(err("IMPORT_INTEGRITY_MISMATCH", &import.uri));
                }
            }
        }
    }
    graph::load(manifest, documents, files)
}

pub fn load_zip(bytes: &[u8]) -> Result<LoadedProject> {
    load_zip_with_document_observer(bytes, |_, _| {})
}

pub fn load_zip_with_document_observer(
    bytes: &[u8],
    observe: impl FnMut(&FileRecord, &IfcxDocument),
) -> Result<LoadedProject> {
    let mut zip =
        ZipArchive::new(Cursor::new(bytes)).map_err(|e| err("INVALID_ZIP", e.to_string()))?;
    if zip.len() > MAX_FILES {
        return Err(err("PACKAGE_LIMIT", "Too many archive entries"));
    }
    let mut files = Files::new();
    let mut names = BTreeSet::new();
    let mut total = 0u64;
    for i in 0..zip.len() {
        let file = zip
            .by_index(i)
            .map_err(|e| err("INVALID_ZIP", e.to_string()))?;
        if file.is_dir() {
            continue;
        }
        let name = file.name().to_string();
        safe_path(&name)?;
        if !names.insert(name.to_lowercase()) {
            return Err(err("DUPLICATE_PATH", name));
        }
        let limit = if name == "manifest.json" {
            MAX_MANIFEST
        } else {
            MAX_FILE
        };
        let limit = limit.min(MAX_TOTAL.saturating_sub(total));
        if file.size() > limit {
            return Err(err("PACKAGE_LIMIT", name));
        }
        let mut content = Vec::new();
        file.take(limit + 1)
            .read_to_end(&mut content)
            .map_err(|e| err("INVALID_ZIP", e.to_string()))?;
        total += content.len() as u64;
        if content.len() as u64 > MAX_FILE || total > MAX_TOTAL {
            return Err(err("PACKAGE_LIMIT", "Expanded archive size limit exceeded"));
        }
        files.insert(name, content);
    }
    load_files_with_document_observer(files, observe)
}

pub fn encode_zip(files: &Files) -> Result<Vec<u8>> {
    load_files(files.clone())?;
    let mut writer = ZipWriter::new(Cursor::new(Vec::new()));
    let options = SimpleFileOptions::default()
        .compression_method(CompressionMethod::Deflated)
        .last_modified_time(zip::DateTime::default());
    for (path, bytes) in files {
        writer
            .start_file(path, options)
            .map_err(|e| err("ZIP_WRITE", e.to_string()))?;
        writer
            .write_all(bytes)
            .map_err(|e| err("ZIP_WRITE", e.to_string()))?;
    }
    Ok(writer
        .finish()
        .map_err(|e| err("ZIP_WRITE", e.to_string()))?
        .into_inner())
}

/// Seal the exact document bytes. Only manifest-listed documents enter a package.
pub fn seal_files(project_id: &str, entrypoint: &str, mut files: Files) -> Result<Files> {
    files.remove("manifest.json");
    let mut entries = Vec::new();
    for (path, bytes) in &files {
        safe_path(path)?;
        let doc: IfcxDocument = parse(bytes, path)?;
        entries.push(FileRecord {
            path: path.clone(),
            id: doc.header.id,
            profile: doc
                .header
                .additional
                .get("openaecProfile")
                .and_then(|v| v.as_str())
                .unwrap_or("ifcx-alpha")
                .into(),
            sha256: hash(bytes),
        });
    }
    let manifest = Manifest {
        format: "openaec-ifcx-project".into(),
        version: "0.1".into(),
        project_id: project_id.into(),
        entrypoint: entrypoint.into(),
        required_profiles: vec!["openaec-reference:0.1".into()],
        files: entries,
    };
    files.insert(
        "manifest.json".into(),
        serde_json::to_vec_pretty(&manifest).map_err(|e| err("SERIALIZATION", e.to_string()))?,
    );
    Ok(files)
}

#[cfg(not(target_arch = "wasm32"))]
pub fn read_directory(dir: &Path) -> Result<Files> {
    read_directory_bounded(dir, MAX_TOTAL, MAX_FILES, MAX_MANIFEST)
}
#[cfg(not(target_arch = "wasm32"))]
fn bounded_read(path: &Path, limit: u64) -> Result<Vec<u8>> {
    let file = std::fs::File::open(path).map_err(|e| err("IO", e.to_string()))?;
    if file.metadata().map_err(|e| err("IO", e.to_string()))?.len() > limit {
        return Err(err("PACKAGE_LIMIT", path.display().to_string()));
    }
    let mut bytes = Vec::new();
    file.take(limit.saturating_add(1))
        .read_to_end(&mut bytes)
        .map_err(|e| err("IO", e.to_string()))?;
    if bytes.len() as u64 > limit {
        return Err(err("PACKAGE_LIMIT", path.display().to_string()));
    }
    Ok(bytes)
}
#[cfg(not(target_arch = "wasm32"))]
fn read_directory_bounded(
    dir: &Path,
    max_total: u64,
    max_files: usize,
    max_manifest: u64,
) -> Result<Files> {
    let root = dir.canonicalize().map_err(|e| err("IO", e.to_string()))?;
    let manifest_path = root
        .join("manifest.json")
        .canonicalize()
        .map_err(|e| err("IO", e.to_string()))?;
    if !manifest_path.starts_with(&root) {
        return Err(err("UNSAFE_PATH", "manifest.json"));
    }
    let manifest_bytes = bounded_read(&manifest_path, max_manifest.min(max_total))?;
    let manifest: Manifest = parse(&manifest_bytes, "manifest.json")?;
    if manifest.files.len().saturating_add(1) > max_files {
        return Err(err("PACKAGE_LIMIT", "Too many manifest files"));
    }
    let mut total = manifest_bytes.len() as u64;
    let mut files = Files::new();
    files.insert("manifest.json".into(), manifest_bytes);
    for entry in manifest.files {
        safe_path(&entry.path)?;
        let p = root
            .join(&entry.path)
            .canonicalize()
            .map_err(|e| err("IO", e.to_string()))?;
        if !p.starts_with(&root) {
            return Err(err("UNSAFE_PATH", &entry.path));
        }
        let bytes = bounded_read(&p, MAX_FILE.min(max_total.saturating_sub(total)))?;
        total += bytes.len() as u64;
        if files.insert(entry.path.clone(), bytes).is_some() {
            return Err(err("DUPLICATE_PATH", &entry.path));
        }
    }
    Ok(files)
}
#[cfg(target_arch = "wasm32")]
pub fn read_directory(_: &Path) -> Result<Files> {
    Err(err(
        "UNSUPPORTED_IO",
        "Use in-memory ZIP loading in the browser",
    ))
}
pub fn validate_directory(dir: &Path) -> Result<LoadedProject> {
    load_files(read_directory(dir)?)
}

#[cfg(test)]
mod directory_limits {
    use super::*;
    #[test]
    fn directory_limits_apply_before_loading_the_entire_inventory() {
        let temp = tempfile::tempdir().unwrap();
        let root = temp.path();
        let manifest=serde_json::to_vec(&serde_json::json!({"format":"openaec-ifcx-project","version":"0.1","projectId":"test","entrypoint":"a","files":[{"path":"a.ifcx","id":"a","profile":"ifcx-alpha","sha256":""},{"path":"b.ifcx","id":"b","profile":"ifcx-alpha","sha256":""}]})).unwrap();
        std::fs::write(root.join("manifest.json"), &manifest).unwrap();
        for name in ["a.ifcx", "b.ifcx"] {
            std::fs::write(root.join(name), b"0123456789").unwrap();
        }
        assert_eq!(
            read_directory_bounded(root, manifest.len() as u64 + 15, 10, 4096)
                .unwrap_err()
                .code,
            "PACKAGE_LIMIT"
        );
        assert_eq!(
            read_directory_bounded(root, 4096, 2, 4096)
                .unwrap_err()
                .code,
            "PACKAGE_LIMIT"
        );
        assert_eq!(
            read_directory_bounded(root, 4096, 10, 8).unwrap_err().code,
            "PACKAGE_LIMIT"
        );
    }
}
