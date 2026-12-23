//! Compact source sheets; complete source variants are archived. Reviewed source/model pairs are never reapproved by regeneration.
use super::super::{derivation, link, node};
use ifcx_project::{Files, ProjectError, Result};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{collections::BTreeMap, io::Read};
const SOURCES: [(&str, &[u8], &str, &str); 5] = [
    ("pp21",include_bytes!("../data/demo/pp21.ifcx.gz"),include_str!("../data/demo/pp21-bindings.json"),"drawings/pp21.ifcx"),
    ("cp21",include_bytes!("../data/demo/cp21.ifcx.gz"),include_str!("../data/demo/cp21-bindings.json"),"drawings/cp21.ifcx"),
    ("bds21",include_bytes!("../data/demo/bds21.ifcx.gz"),include_str!("../data/demo/bds21-bindings.json"),"drawings/bds21.ifcx"),
    ("bp22",include_bytes!("../data/demo/bp22.ifcx.gz"),include_str!("../data/demo/bp22-bindings.json"),"drawings/first.ifcx"),
    ("bp23",include_bytes!("../data/demo/bp23.ifcx.gz"),include_str!("../data/demo/bp23-bindings.json"),"drawings/roof.ifcx"),
];
fn checked_bindings(
    name: &str,
    compressed: &[u8],
    review: &Value,
    elements: &BTreeMap<String, Value>,
) -> Result<BTreeMap<String, Value>> {
    let fail = |message: String| {
        ProjectError::new(
            "SOURCE_DRAWING_MODEL_REVISION",
            format!("{name}: {message}"),
        )
    };
    let hash = format!("{:x}", Sha256::digest(compressed));
    if review["drawingSeedSha256"].as_str() != Some(hash.as_str()) {
        return Err(fail(
            "Drawing seed changed; explicitly recheck source/model correspondence".into(),
        ));
    }
    let mut bindings = BTreeMap::new();
    for (target, expected) in review["bindings"]
        .as_object()
        .ok_or_else(|| fail("Missing reviewed bindings".into()))?
    {
        let element = elements
            .get(target)
            .ok_or_else(|| fail(format!("Bound model object missing: {target}")))?;
        let input=derivation(&[element],"Reviewed shared authoring identity; drawing source dimensions remain independent of model measurements");
        if input["inputs"][0]["fingerprint"] != *expected {
            return Err(fail(format!("Bound model object changed: {target}")));
        }
        let path = format!("/bindings/{name}/{}", target.rsplit('/').next().unwrap());
        bindings.insert(target.clone(),node(&path,&format!("{} / model binding",name.to_uppercase()),json!({"openaec::annotation":{"kind":"source-model-binding","status":"shared-authoring-identity"},"openaec::derivation":input}),vec![link("binds",target)]));
    }
    Ok(bindings)
}
pub(super) fn enrich(files: &mut Files, elements: &BTreeMap<String, Value>) -> Result<()> {
    let ground: Value = serde_json::from_slice(&files["ground/foundation.ifcx"])
        .map_err(|e| ProjectError::new("SOURCE_DRAWING", e.to_string()))?;
    let pile_node = ground["data"]
        .as_array()
        .unwrap()
        .iter()
        .find(|n| n["path"] == "/ground/pile-plan-integration")
        .ok_or_else(|| ProjectError::new("SOURCE_DRAWING", "Missing pile inputs"))?;
    for (name, compressed, review_json, output_path) in SOURCES {
        let review: Value = serde_json::from_str(review_json)
            .map_err(|e| ProjectError::new("SOURCE_DRAWING_MODEL_REVISION", e.to_string()))?;
        let bindings = checked_bindings(name, compressed, &review, elements)?;
        let mut bytes = Vec::new();
        flate2::read::GzDecoder::new(compressed)
            .read_to_end(&mut bytes)
            .map_err(|e| ProjectError::new("SOURCE_DRAWING_SEED", e.to_string()))?;
        let mut d: Value = serde_json::from_slice(&bytes)
            .map_err(|e| ProjectError::new("SOURCE_DRAWING_SEED", e.to_string()))?;
        for n in d["data"].as_array_mut().unwrap() {
            let mut inputs = Vec::new();
            for target in n["attributes"]["openaec::links"]
                .as_array()
                .into_iter()
                .flatten()
                .filter_map(|l| l["target"].as_str())
            {
                if target.starts_with("/elements/") || target.starts_with("/spaces/") {
                    inputs.push(bindings.get(target).ok_or_else(|| {
                        ProjectError::new(
                            "SOURCE_DRAWING_MODEL_REVISION",
                            format!("{name}: Unreviewed model link {target}"),
                        )
                    })?);
                }
            }
            if name == "pp21"
                && n["attributes"]["openaec::annotation"]
                    .get("pileNumber")
                    .is_some()
            {
                let a = &n["attributes"]["openaec::annotation"];
                let load = pile_node["attributes"]["openaec::explorer::pilePlanInput"]["loads"]
                    .as_array()
                    .unwrap()
                    .iter()
                    .find(|l| l["number"] == a["pileNumber"])
                    .ok_or_else(|| {
                        ProjectError::new("SOURCE_DRAWING_LOAD_REVISION", "Missing PP-21 load")
                    })?;
                if load["designLoadKn"] != a["designLoadKn"]
                    || !n["attributes"]["openaec::links"]
                        .as_array()
                        .unwrap()
                        .iter()
                        .any(|l| l["relation"] == "depicts" && l["target"] == load["element"])
                {
                    return Err(ProjectError::new("SOURCE_DRAWING_LOAD_REVISION","PP-21 original load/identity differs from Pile Plan inputs; recheck source pair"));
                }
                inputs.push(pile_node);
            }
            if !inputs.is_empty() {
                n["attributes"]["openaec::derivation"]=derivation(&inputs,"Original source sheet bound to reviewed model identities; source dimensions are not recalculated from model geometry");
            }
        }
        d["data"]
            .as_array_mut()
            .unwrap()
            .extend(bindings.into_values());
        d["imports"] = super::drawing_imports();
        let bytes = serde_json::to_vec(&d).unwrap();
        if bytes.len() > 64 * 1024 * 1024 {
            return Err(ProjectError::new(
                "SOURCE_DRAWING_SIZE",
                format!("{name}: native drawing exceeds qualified 64 MiB byte limit"),
            ));
        }
        ifccad::load_ifccad_bytes(&bytes, Default::default())
            .map_err(|e| ProjectError::new("SOURCE_DRAWING_IFCCAD", format!("{name}: {e}")))?;
        files.insert(output_path.into(), bytes);
    }
    Ok(())
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn reviewed_model_or_seed_changes_cannot_be_blessed_by_regeneration() {
        let mut elements = BTreeMap::new();
        let value = node(
            "/elements/p",
            "Paal",
            json!({"openaec::reference::elementRole":"component"}),
            vec![],
        );
        let fingerprint = derivation(&[&value], "test")["inputs"][0]["fingerprint"].clone();
        elements.insert("/elements/p".into(), value);
        let bytes = b"seed";
        let review = json!({"drawingSeedSha256":format!("{:x}",Sha256::digest(bytes)),"bindings":{"/elements/p":fingerprint}});
        assert!(checked_bindings("test", bytes, &review, &elements).is_ok());
        assert!(checked_bindings("test", b"changed", &review, &elements).is_err());
        elements.get_mut("/elements/p").unwrap()["attributes"]["openaec::label"] = json!("changed");
        assert!(checked_bindings("test", bytes, &review, &elements).is_err());
        elements.clear();
        assert!(checked_bindings("test", bytes, &review, &elements).is_err());
    }
    #[test]
    fn first_floor_annotations_reject_changed_or_missing_room_nodes() {
        let root=std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../examples/reference-school");
        let mut nodes=BTreeMap::new();
        for name in ["architecture","services","foundation","context"] {
            let d: Value=serde_json::from_slice(&std::fs::read(root.join(format!("models/{name}.ifcx"))).unwrap()).unwrap();
            for n in d["data"].as_array().unwrap() {if n["attributes"].get("openaec::reference::elementRole").is_some() || n["attributes"].get("openaec::space").is_some() {nodes.insert(n["path"].as_str().unwrap().to_owned(),n.clone());}}
        }
        let review:Value=serde_json::from_str(include_str!("../data/demo/bp22-bindings.json")).unwrap();
        let room=review["bindings"].as_object().unwrap().keys().find(|p|p.starts_with("/spaces/1.")).unwrap();
        for missing in [false,true] {
            let mut revised=nodes.clone();
            if missing {revised.remove(room);}else{revised.get_mut(room).unwrap()["attributes"]["openaec::space"]["areaM2"]=json!(999.);}
            let mut files=Files::new();files.insert("ground/foundation.ifcx".into(),std::fs::read(root.join("ground/foundation.ifcx")).unwrap());
            let error=enrich(&mut files,&revised).expect_err("Changed floor room requires new source annotation review");
            assert_eq!(error.code,"SOURCE_DRAWING_MODEL_REVISION");assert!(!files.contains_key("drawings/first.ifcx"));
        }
    }

}
