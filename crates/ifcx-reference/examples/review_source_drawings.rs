//! Explicit one-time authoring baseline; never invoked by normal generation.
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    collections::{BTreeMap, BTreeSet},
    env, fs,
    io::{Read, Write},
    path::Path,
};
fn main() -> Result<(), Box<dyn std::error::Error>> {
    let args: Vec<_> = env::args().collect();
    if args.len() < 3 {
        return Err(
            "Usage: review_source_drawings <model-project-directory> <drawing-seed.gz>...".into(),
        );
    }
    let mut model = BTreeMap::new();
    for name in ["architecture", "services", "foundation", "context"] {
        let d: Value = serde_json::from_slice(&fs::read(
            Path::new(&args[1]).join(format!("models/{name}.ifcx")),
        )?)?;
        for n in d["data"].as_array().ok_or("Model data")? {
            if n["attributes"].get("openaec::reference::elementRole").is_some() || n["attributes"].get("openaec::space").is_some() {
                model.insert(n["path"].as_str().unwrap().to_owned(), n.clone());
            }
        }
    }
    for seed in &args[2..] {
        let compressed = fs::read(seed)?;
        let mut bytes = Vec::new();
        flate2::read::GzDecoder::new(&compressed[..]).read_to_end(&mut bytes)?;
        let d: Value = serde_json::from_slice(&bytes)?;
        let data = d["data"].as_array().ok_or("Drawing data")?;
        let root = data
            .iter()
            .find(|n| n["attributes"].get("ifccad::drawing").is_some())
            .ok_or("Root")?;
        let id = root["attributes"]["openaec::annotation"]["report"]["document"]
            .as_str()
            .ok_or("Source code")?
            .to_lowercase()
            .replace('-', "");
        let output = Path::new(seed)
            .parent()
            .unwrap()
            .join(format!("{id}-bindings.json"));
        let targets: BTreeSet<_> = data
            .iter()
            .flat_map(|n| {
                n["attributes"]["openaec::links"]
                    .as_array()
                    .into_iter()
                    .flatten()
            })
            .filter_map(|l| l["target"].as_str())
            .filter(|t| t.starts_with("/elements/") || t.starts_with("/spaces/"))
            .collect();
        let mut bindings = BTreeMap::new();
        for target in targets {
            let raw = model
                .get(target)
                .ok_or_else(|| format!("Drawing links to missing physical object {target}"))?;
            let n = serde_json::from_value(raw.clone())?;
            bindings.insert(target, ifcx_project::node_fingerprint(&n));
        }
        let value = json!({"drawingSeedSha256":format!("{:x}",Sha256::digest(&compressed)),"sourceDwgSha256":root["attributes"]["openaec::annotation"]["report"]["sourceDwgSha256"],"bindings":bindings});
        fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&output)?
            .write_all(&serde_json::to_vec_pretty(&value)?)?;
        println!(
            "{}: {} reviewed model/room bindings",
            output.display(),
            bindings.len()
        );
    }
    Ok(())
}
