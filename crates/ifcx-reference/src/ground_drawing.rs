//! Curated BP-21 native drawing. Generation needs no private PDF, DWG or IFC.
use super::super::{derivation, link, node};
use ifcx_project::{Files, ProjectError, Result};
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::{collections::BTreeMap, io::Read};

pub(super) fn enrich(
    files: &mut Files,
    _seed: &Value,
    elements: &BTreeMap<String, Value>,
) -> Result<()> {
    // This is a reviewed source/model pair, not a baseline that generation may
    // reset. A new model or drawing revision requires an explicit binding review.
    let reviewed: Value = serde_json::from_str(include_str!("../data/demo/bp21-bindings.json"))
        .map_err(|e| ProjectError::new("BP21_MODEL_REVISION", e.to_string()))?;
    let seed_hash = format!(
        "{:x}",
        Sha256::digest(include_bytes!("../data/demo/bp21.ifcx.gz"))
    );
    if reviewed["drawingSeedSha256"].as_str() != Some(seed_hash.as_str()) {
        return Err(ProjectError::new(
            "BP21_MODEL_REVISION",
            "BP-21 drawing seed changed; explicitly recheck the source/model bindings.",
        ));
    }
    let mut model_derivations = BTreeMap::new();
    for (target, expected) in reviewed["bindings"]
        .as_object()
        .ok_or_else(|| ProjectError::new("BP21_MODEL_REVISION", "Missing reviewed bindings"))?
    {
        let element = elements.get(target).ok_or_else(|| {
            ProjectError::new(
                "BP21_MODEL_REVISION",
                format!("BP-21 bound model object missing: {target}"),
            )
        })?;
        let input = derivation(&[element],
            "BP-21 identity binding to this model snapshot; source geometry and dimension values remain independent");
        if &input["inputs"][0]["fingerprint"] != expected {
            return Err(ProjectError::new("BP21_MODEL_REVISION",
                format!("BP-21 bound model object changed: {target}; explicitly recheck bindings before regeneration.")));
        }
        model_derivations.insert(target.clone(), input);
    }
    let mut bytes = Vec::new();
    flate2::read::GzDecoder::new(&include_bytes!("../data/demo/bp21.ifcx.gz")[..])
        .read_to_end(&mut bytes)
        .map_err(|e| ProjectError::new("BP21_SEED", e.to_string()))?;
    let mut document: Value = serde_json::from_slice(&bytes)
        .map_err(|e| ProjectError::new("BP21_SEED", e.to_string()))?;
    let mut bindings = BTreeMap::new();
    for n in document["data"].as_array().unwrap() {
        for target in n["attributes"]["openaec::links"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(|l| l["target"].as_str())
        {
            if (target.starts_with("/elements/") || target.starts_with("/spaces/")) && !model_derivations.contains_key(target) {
                return Err(ProjectError::new(
                    "BP21_MODEL_REVISION",
                    format!("Unreviewed BP-21 model binding: {target}"),
                ));
            }
            if !bindings.contains_key(target) {
                if let Some(input) = model_derivations.get(target) {
                    let path = format!("/bindings/bp21/{}", target.rsplit('/').next().unwrap());
                    let binding = node(
                        &path,
                        "BP-21 / model binding",
                        serde_json::json!({
                            "openaec::annotation":{"kind":"source-model-binding","status":"shared-authoring-identity"},
                            "openaec::derivation":input
                        }),
                        vec![link("binds", target)],
                    );
                    bindings.insert(target.to_owned(), binding);
                }
            }
        }
    }
    for n in document["data"].as_array_mut().unwrap() {
        let inputs: Vec<_> = n["attributes"]["openaec::links"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(|l| l["target"].as_str().and_then(|id| bindings.get(id)))
            .collect();
        if !inputs.is_empty() {
            n["attributes"]["openaec::derivation"]=derivation(&inputs,
                "BP-21 source drawing bound to this model snapshot by unique shared authoring IDs. Source dimension values remain independent of model measurements; recheck binding after upstream changes.");
        }
    }
    document["data"]
        .as_array_mut()
        .unwrap()
        .extend(bindings.into_values());
    document["imports"] = super::drawing_imports();
    let bytes = serde_json::to_vec(&document).unwrap();
    ifccad::load_ifccad_bytes(&bytes, Default::default())
        .map_err(|e| ProjectError::new("BP21_IFCCAD", e.to_string()))?;
    files.insert("drawings/ground.ifcx".into(), bytes);
    Ok(())
}

#[cfg(test)]
mod regeneration_tests {
    use super::*;
    fn inputs() -> (BTreeMap<String, Value>, String) {
        let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../../examples/reference-school");
        let drawing: Value =
            serde_json::from_slice(&std::fs::read(root.join("drawings/ground.ifcx")).unwrap())
                .unwrap();
        let linked: std::collections::BTreeSet<_> = drawing["data"]
            .as_array()
            .unwrap()
            .iter()
            .filter(|n| n["path"].as_str().unwrap().starts_with("/bindings/bp21/"))
            .map(|n| {
                n["attributes"]["openaec::derivation"]["inputs"][0]["target"]
                    .as_str()
                    .unwrap()
            })
            .collect();
        let mut elements = BTreeMap::new();
        for name in ["architecture", "services", "foundation", "context"] {
            let doc: Value = serde_json::from_slice(
                &std::fs::read(root.join(format!("models/{name}.ifcx"))).unwrap(),
            )
            .unwrap();
            for n in doc["data"].as_array().unwrap() {
                if n["attributes"].get("openaec::reference::elementRole").is_some() || n["attributes"].get("openaec::space").is_some() {
                    elements.insert(n["path"].as_str().unwrap().to_owned(), n.clone());
                }
            }
        }
        let target = elements
            .iter()
            .find(|(id, n)| {
                linked.contains(id.as_str()) && n["attributes"].get("usd::usdgeom::mesh").is_some()
            })
            .unwrap()
            .0
            .clone();
        (elements, target)
    }
    #[test]
    fn regeneration_cannot_recertify_old_bp21_against_changed_or_missing_model_input() {
        let (elements, target) = inputs();
        for missing in [false, true] {
            let mut revised = elements.clone();
            if missing {
                revised.remove(&target);
            } else {
                let x = &mut revised.get_mut(&target).unwrap()["attributes"]["usd::usdgeom::mesh"]
                    ["points"][0][0];
                *x = serde_json::json!(x.as_f64().unwrap() + 1.0);
            }
            let mut files = Files::new();
            let error = enrich(&mut files, &Value::Null, &revised)
                .expect_err("a changed model requires explicit binding recheck");
            assert_eq!(error.code, "BP21_MODEL_REVISION");
            assert!(files.is_empty());
        }
    }
    #[test]
    fn unchanged_reviewed_model_regenerates_exact_published_drawing() {
        let (elements, _) = inputs();
        let mut files = Files::new();
        enrich(&mut files, &Value::Null, &elements).unwrap();
        // Published demonstration drawings include the final English presentation pass.
        super::super::english_drawings::enrich(&mut files).unwrap();
        let published = std::fs::read(
            std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
                .join("../../examples/reference-school/drawings/ground.ifcx"),
        )
        .unwrap();
        assert_eq!(
            format!("{:x}", Sha256::digest(&files["drawings/ground.ifcx"])),
            format!("{:x}", Sha256::digest(&published)),
            "regenerated English demonstration must match the published drawing exactly"
        );
    }
    #[test]
    fn changed_room_facts_require_rechecking_source_annotation_bindings() {
        let (mut nodes, _) = inputs();
        let root=std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../examples/reference-school");
        let context: Value=serde_json::from_slice(&std::fs::read(root.join("models/context.ifcx")).unwrap()).unwrap();
        for n in context["data"].as_array().unwrap().iter().filter(|n|n["attributes"].get("openaec::space").is_some()) {nodes.insert(n["path"].as_str().unwrap().to_owned(),n.clone());}
        let drawing: Value=serde_json::from_slice(&std::fs::read(root.join("drawings/ground.ifcx")).unwrap()).unwrap();
        let room=drawing["data"].as_array().unwrap().iter().flat_map(|n|n["attributes"]["openaec::links"].as_array().into_iter().flatten()).filter_map(|l|l["target"].as_str()).find(|s|s.starts_with("/spaces/")).unwrap();
        nodes.get_mut(room).unwrap()["attributes"]["openaec::space"]["areaM2"]=serde_json::json!(999.);
        assert!(enrich(&mut Files::new(),&Value::Null,&nodes).is_err(),"changed room facts cannot inherit old source annotations");
    }

}
