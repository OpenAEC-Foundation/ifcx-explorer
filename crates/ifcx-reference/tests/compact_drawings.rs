use ifcx_project::{load_files, load_zip};
use ifcx_reference::building_files;
use serde_json::Value;

fn non_drawing_content_matches_archive(
    path: &str,
    old: &[u8],
    current: &[u8],
    project: &ifcx_project::LoadedProject,
) -> bool {
    if old == current {
        return true;
    }
    let mut old: Value = serde_json::from_slice(old).unwrap();
    let mut current: Value = serde_json::from_slice(current).unwrap();
    if path == "schemas/openaec-reference.ifcx" {
        let schemas = old["schemas"].as_object_mut().unwrap();
        for (before, after) in [
            ("openaec::activity", "openaec::planning::activity"),
            ("openaec::cost", "openaec::cost::costItem"),
        ] {
            let schema = schemas.remove(before).unwrap();
            assert!(schemas.insert(after.into(), schema).is_none());
        }
        let properties = current["schemas"]["openaec::provenance"]["value"]["objectRestrictions"]["values"]
            .as_object_mut()
            .unwrap();
        for name in ["sourceClass", "representation"] {
            assert_eq!(properties.remove(name).unwrap()["optional"], true);
        }
        return old == current;
    }

    let nodes = old["data"].as_array_mut().unwrap();
    let current_nodes = current["data"].as_array_mut().unwrap();
    for (before, after) in match path {
        "cost/estimates.ifcx" => &[("openaec::estimate", "openaec::cost::estimateItem")][..],
        "ground/foundation.ifcx" => &[("openaec::pilePlanInput", "openaec::foundation::pilePlan")],
        "planning/work-packages.ifcx" => &[("openaec::activity", "openaec::planning::activity")],
        _ => &[],
    } {
        for node in nodes.iter_mut() {
            let attrs = node["attributes"].as_object_mut().unwrap();
            if let Some(value) = attrs.remove(*before) {
                assert!(attrs.insert((*after).into(), value).is_none());
            }
        }
    }
    match path {
        "ground/foundation.ifcx" => current_nodes.retain(|n| n["path"] != "/studios/opps/plan-view"),
        "cost/estimates.ifcx" | "quantities/elements.ifcx" => {
            // Fingerprints change with the model serialization. Sources, quantities,
            // prices, methods and referenced identities must still match exactly.
            for node in nodes.iter_mut().chain(current_nodes) {
                for input in node["attributes"]["openaec::derivation"]["inputs"].as_array_mut().unwrap() {
                    input.as_object_mut().unwrap().remove("fingerprint").unwrap();
                }
            }
        }
        "models/architecture.ifcx" | "models/services.ifcx" | "models/foundation.ifcx" => {
            let mut storeys = std::collections::BTreeMap::new();
            for level in project.nodes.values().filter(|n| {
                n.attributes.get("openaec::spatial").is_some_and(|v| v["kind"] == "storey")
            }) {
                for child in level.children.values().flatten() {
                    assert!(storeys.insert(child, &level.path).is_none());
                }
            }
            let quantified: std::collections::BTreeSet<_> = project.links.iter()
                .filter(|link| link.relation == "quantifies")
                .map(|link| link.target.as_str())
                .collect();
            for node in current_nodes {
                let path = node["path"].as_str().unwrap().to_owned();
                let attrs = node["attributes"].as_object_mut().unwrap();
                let mut original = serde_json::json!({
                    "storey": storeys[&path],
                    "billable": quantified.contains(path.as_str()),
                });
                for (field, key) in [
                    ("category", "openaec::reference::category"),
                    ("role", "openaec::reference::elementRole"),
                    ("phase", "openaec::reference::phase"),
                    ("type", "openaec::elementType"),
                    ("materialSet", "openaec::materialLayerSet"),
                ] {
                    if let Some(value) = attrs.remove(key) {
                        original[field] = value;
                    }
                }
                let origin = attrs.get_mut("openaec::provenance").unwrap().as_object_mut().unwrap();
                for field in ["sourceClass", "representation"] {
                    original[field] = origin.remove(field).unwrap();
                }
                original["materials"] = attrs.remove("openaec::assignedMaterials").unwrap_or_else(|| {
                    let layers = original["materialSet"].as_str().map(|set| {
                        project.nodes[set].attributes["openaec::materialLayers"]["layers"].as_array().unwrap()
                    });
                    Value::Array(layers.into_iter().flatten().map(|layer| layer["material"].clone()).collect())
                });
                assert!(attrs.insert("openaec::element".into(), original).is_none());
            }
        }
        _ => {}
    }
    old == current
}

#[test]
fn compact_defaults_keep_archive_lineage_all_domains_and_six_linked_source_sheets() {
 let root=std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../..");
 let archive=load_zip(&std::fs::read(root.join("examples/archives/full-source-drawings/reference-school.ifcx.zip")).unwrap()).unwrap();
 let files=building_files().unwrap();let p=load_files(files.clone()).unwrap();
 for (id,dims) in [(1,116),(2,113),(3,17),(7,44),(8,229),(9,76)] {
  let n=&p.nodes[&format!("/cad/d{id}")];assert_eq!(n.attributes["openaec::annotation"]["profile"],"compact-demonstration","d{id}");
  assert_eq!(n.attributes["openaec::annotation"]["report"]["inventory"]["linearDimensions"].as_u64().unwrap(),dims,"d{id}");
  let prefix=format!("/cad/d{id}/");
  for node in p.nodes.values().filter(|n|n.path.starts_with(&prefix)) {
   if let Some(block)=node.attributes.get("ifccad::blockDefinition") {assert!(!block["name"].as_str().unwrap().contains("3D"));}
  }
 }
    for (path, bytes) in &archive.files {
        if path.starts_with("drawings/") || [
            "manifest.json", "project.ifcx", "analysis/entrance.ifcx",
            "calculations/illustrations.ifcx", "schemas/openaec-building.ifcx", "sources/register.ifcx",
        ].contains(&path.as_str()) {
            continue;
        }
        assert!(non_drawing_content_matches_archive(path, bytes, &files[path], &p), "Non-drawing domain changed: {path}");
    }
 assert!(!files.contains_key("analysis/entrance.ifcx"));
 assert!(files.contains_key("analysis/foundation.ifcx"));
 assert_eq!(p.nodes.values().filter(|n|n.attributes.contains_key("openaec::formula")).count(),27);
 assert_eq!(p.nodes.values().filter(|n|n.attributes.contains_key("openaec::drawing")).count(),6);
 assert!(p.nodes.values().any(|n|n.path.starts_with("/cad/d2/")&&n.attributes.get("openaec::links").and_then(|v|v.as_array()).is_some_and(|links|links.iter().any(|l|l["relation"]=="annotates"&&l["target"].as_str().is_some_and(|s|s.starts_with("/spaces/1."))))));
 for (key,id) in [("upper-roof",4),("section-x",5),("section-y",6)] {
  assert!(!files.contains_key(&format!("drawings/{key}.ifcx")));assert!(!p.nodes.contains_key(&format!("/cad/d{id}")));
 }
 assert!(p.warnings.is_empty(),"{:?}",p.warnings);
}
