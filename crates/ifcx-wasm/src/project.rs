mod session;
pub use session::ProjectSession;
use base64::{engine::general_purpose::STANDARD, Engine};
use serde_json::{json, Value};
use std::collections::{BTreeMap, BTreeSet};
use wasm_bindgen::prelude::*;
/// Exact verified standalone drawing snapshots; never silently drop project overlays.
fn native_cad_sources(p: &ifcx_project::LoadedProject) -> BTreeMap<String, Value> {
    let mut sources = BTreeMap::new();
    let mut ambiguous = BTreeSet::new();
    for file in &p.manifest.files {
        let Some(bytes) = p.files.get(&file.path) else {
            continue;
        };
        if bytes.len() > 64 * 1024 * 1024 {
            continue;
        }
        let Ok(doc) = serde_json::from_slice::<Value>(bytes) else {
            continue;
        };
        let Some(data) = doc["data"].as_array() else {
            continue;
        };
        let roots: Vec<_> = data
            .iter()
            .filter(|n| n["attributes"].get("ifccad::drawing").is_some())
            .filter_map(|n| n["path"].as_str())
            .collect();
        if roots.is_empty() {
            continue;
        }
        let matches = data.iter().all(|n| {
            let Ok(source) = serde_json::from_value::<ifcx_core::IfcxDataEntry>(n.clone()) else {
                return false;
            };
            p.nodes.get(&source.path).is_some_and(|composed| {
                ifcx_project::node_fingerprint(&source) == ifcx_project::node_fingerprint(composed)
            })
        });
        if !matches {
            continue;
        }
        for root in roots {
            if ambiguous.contains(root) {
                continue;
            }
            if sources.remove(root).is_some() {
                ambiguous.insert(root.to_owned());
                continue;
            }
            let rich = data.iter().any(|n| {
                ["ifccad::text", "ifccad::dimension", "ifccad::hatch"]
                    .iter()
                    .any(|key| n["attributes"].get(key).is_some())
            });
            sources.insert(root.into(),json!({"name":file.path.rsplit('/').next().unwrap_or("drawing.ifcx"),"sha256":file.sha256,"data":STANDARD.encode(bytes),"rich":rich}));
        }
    }
    sources
}
/// Same offline checksum/import/reference checks as the CLI.
#[wasm_bindgen]
pub fn load_project_zip(bytes: &[u8]) -> Result<String, JsValue> {
    let p = ifcx_project::load_zip(bytes).map_err(|e| JsValue::from_str(&e.to_string()))?;
    let sources = native_cad_sources(&p);
    // Serialize the validated graph by reference. Building an intermediate Value
    // duplicates millions of geometry numbers and arrays before sending JSON.
    #[derive(serde::Serialize)]
    struct BrowserProject<'a> {
        #[serde(flatten)]
        project: &'a ifcx_project::LoadedProject,
        #[serde(rename = "cadSources")]
        sources: BTreeMap<String, Value>,
    }
    serde_json::to_string(&BrowserProject {
        project: &p,
        sources,
    })
    .map_err(|e| JsValue::from_str(&e.to_string()))
}
#[cfg(test)]
#[path = "project_tests.rs"]
mod tests;
