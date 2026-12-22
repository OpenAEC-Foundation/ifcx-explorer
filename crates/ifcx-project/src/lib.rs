//! Experimental, offline OpenAEC project packaging. Not a complete IFC5 validator.
mod graph;
mod inherit;
mod package;
use ifcx_core::IfcxDataEntry;
pub use package::{
    encode_zip, load_files, load_files_with_document_observer, load_zip,
    load_zip_with_document_observer, read_directory, seal_files, validate_directory,
};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, BTreeSet};

pub type Files = BTreeMap<String, Vec<u8>>;
#[derive(Debug, thiserror::Error, Serialize)]
#[error("{code}: {message}")]
pub struct ProjectError {
    pub code: String,
    pub message: String,
}
impl ProjectError {
    pub fn new(code: &str, message: impl Into<String>) -> Self {
        Self {
            code: code.into(),
            message: message.into(),
        }
    }
}
pub type Result<T> = std::result::Result<T, ProjectError>;
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileRecord {
    pub path: String,
    pub id: String,
    pub profile: String,
    pub sha256: String,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Manifest {
    pub format: String,
    pub version: String,
    pub project_id: String,
    pub entrypoint: String,
    #[serde(default)]
    pub required_profiles: Vec<String>,
    pub files: Vec<FileRecord>,
}
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, PartialOrd, Ord)]
pub struct Link {
    pub source: String,
    pub target: String,
    pub relation: String,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Diagnostic {
    pub code: String,
    pub message: String,
    pub node: Option<String>,
}
#[derive(Serialize, Deserialize)]
pub struct LoadedProject {
    pub manifest: Manifest,
    pub documents: Vec<String>,
    /// OpenAEC schema versions the documents use; an import counts before a header.
    #[serde(default, rename = "schemaVersions")]
    pub schema_versions: Vec<String>,
    pub nodes: BTreeMap<String, IfcxDataEntry>,
    pub links: Vec<Link>,
    pub warnings: Vec<Diagnostic>,
    #[serde(skip)]
    pub files: Files,
    /// Exact final-node equivalence for imported source documents at load time.
    /// Valid only for this loaded graph; mutation invalidates this provenance.
    #[serde(skip)]
    pub source_equivalence: BTreeMap<String, bool>,
    /// Names of the attributes a node got through `inherits`. All else is what the files say.
    #[serde(skip)]
    pub inherited: BTreeMap<String, BTreeSet<String>>,
}
impl std::fmt::Debug for LoadedProject {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("LoadedProject")
            .field("project", &self.manifest.project_id)
            .field("documents", &self.documents)
            .field("nodes", &self.nodes.len())
            .field("warnings", &self.warnings)
            .finish()
    }
}

/// Hash of the semantic JSON node, independent of HashMap iteration order.
pub fn node_fingerprint(node: &IfcxDataEntry) -> String {
    use sha2::{Digest, Sha256};
    let value = serde_json::to_value(node).expect("JSON-backed node serializes");
    format!(
        "{:x}",
        Sha256::digest(serde_json::to_vec(&value).expect("JSON value serializes"))
    )
}
