use base64::{engine::general_purpose::STANDARD, Engine};
use ifcx_project::{FileRecord, Files, LoadedProject};
use ifcx_core::IfcxDataEntry;
use serde::Serialize;
use std::collections::{BTreeMap, BTreeSet};
use wasm_bindgen::prelude::*;

#[derive(Clone, Serialize)]
struct DrawingSource {
    name: String,
    sha256: String,
    rich: bool,
    #[serde(skip)]
    path: String,
}

// Original-node equivalence proves retained members are unchanged. Completeness
// also excludes newly composed members that standalone source bytes would omit.
// Those bytes do state what a node inherits, so only its own attributes count.
fn drawing_member(node: &IfcxDataEntry, root: &str, inherited: Option<&BTreeSet<String>>) -> bool {
    let own = |key: &str| !inherited.is_some_and(|names| names.contains(key));
    node.path == root
        || node.path.strip_prefix(root).is_some_and(|tail| tail.starts_with('/'))
        || (own("openaec::drawingRef")
            && node.attributes.get("openaec::drawingRef").and_then(|v| v.as_str()) == Some(root)
            && node.attributes.keys().any(|key| key.starts_with("ifccad::") && own(key)))
}

/// Owns an immutable validated projection and original bytes in the loader
/// worker. Drawing descriptors reuse the original parse; no CAD file is read
/// again or encoded into the initial browser projection.
#[wasm_bindgen]
pub struct ProjectSession {
    files: Files,
    projection: Option<String>,
    sources: BTreeMap<String, DrawingSource>,
}

impl ProjectSession {
    pub(super) fn read(bytes: &[u8]) -> ifcx_project::Result<Self> {
        let mut candidates = Vec::<(FileRecord, Vec<(String, usize)>, bool)>::new();
        let project = ifcx_project::load_zip_with_document_observer(bytes, |file, doc| {
            // An overlay describes changes to another source, not a complete
            // standalone drawing, even if it redeclares the drawing root.
            if doc.header.additional.get("openaecComposition").and_then(|v| v.as_str()) == Some("overlay") {return;}
            let roots: Vec<_> = doc.data.iter()
                .filter(|n| n.attributes.contains_key("ifccad::drawing"))
                .map(|n| (n.path.clone(), doc.data.iter().filter(|member| drawing_member(member, &n.path, None)).count())).collect();
            if roots.is_empty() {return;}
            let rich = doc.data.iter().any(|n| ["ifccad::text", "ifccad::dimension", "ifccad::hatch"]
                .iter().any(|key| n.attributes.contains_key(*key)));
            candidates.push((file.clone(), roots, rich));
        })?;
        let mut sources = BTreeMap::new();
        let mut ambiguous = BTreeSet::new();
        for (file, roots, rich) in candidates {
            if project.source_equivalence.get(&file.id) != Some(&true)
                || project.files[&file.path].len() > 64 * 1024 * 1024 {continue;}
            for (root, original_members) in roots {
                if project.nodes.values().filter(|node| drawing_member(node, &root, project.inherited.get(&node.path))).count() != original_members {
                    continue;
                }
                if ambiguous.contains(&root) {continue;}
                if sources.remove(&root).is_some() {ambiguous.insert(root); continue;}
                sources.insert(root, DrawingSource {
                    name: file.path.rsplit('/').next().unwrap_or("drawing.ifcx").into(),
                    path: file.path.clone(), sha256: file.sha256.clone(), rich,
                });
            }
        }
        let projection = Self::serialize_project(&project, &sources)
            .map_err(|e| ifcx_project::ProjectError::new("SERIALIZATION", e))?;
        // The viewer owns the projected graph after this one transfer. Keep
        // only immutable verified files and small source descriptors here.
        Ok(Self {files: project.files, sources, projection: Some(projection)})
    }

    pub(super) fn project_json(&mut self) -> Result<String, String> {
        self.projection.take().ok_or_else(|| "Projectgegevens zijn al overgedragen.".to_owned())
    }

    fn serialize_project(project: &LoadedProject, sources: &BTreeMap<String, DrawingSource>) -> Result<String, String> {
        #[derive(Serialize)]
        struct BrowserProject<'a> {
            #[serde(flatten)]
            project: &'a LoadedProject,
            #[serde(rename = "cadSources")]
            sources: &'a BTreeMap<String, DrawingSource>,
        }
        serde_json::to_string(&BrowserProject {project, sources})
            .map_err(|e| e.to_string())
    }

    pub(super) fn source_json(&self, sheet: &str) -> Result<String, String> {
        let source = self.sources.get(sheet)
            .ok_or_else(|| "Geen ongewijzigde zelfstandige IFCX-tekening in dit project.".to_owned())?;
        let bytes = &self.files[&source.path];
        // Package bytes were checksum-checked and source-equivalence was proved
        // during composition. Neither is exposed for mutation by this session.
        serde_json::to_string(&serde_json::json!({
            "name":source.name,"sha256":source.sha256,"rich":source.rich,
            "data":STANDARD.encode(bytes),
        })).map_err(|e| e.to_string())
    }
}

#[wasm_bindgen]
impl ProjectSession {
    #[wasm_bindgen(constructor)]
    pub fn new(bytes: &[u8]) -> Result<ProjectSession, JsValue> {
        Self::read(bytes).map_err(|e| JsValue::from_str(&e.to_string()))
    }
    pub fn browser_project(&mut self) -> Result<String, JsValue> {
        self.project_json().map_err(|e| JsValue::from_str(&e))
    }
    pub fn cad_source(&self, sheet: &str) -> Result<String, JsValue> {
        self.source_json(sheet).map_err(|e| JsValue::from_str(&e))
    }
}
