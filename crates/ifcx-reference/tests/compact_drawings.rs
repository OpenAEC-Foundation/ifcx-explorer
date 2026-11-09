use ifcx_project::{load_files, load_zip};
use ifcx_reference::building_files;
use serde_json::Value;

fn studio_keys_match_archive(path: &str, old: &[u8], current: &[u8]) -> bool {
    let renames: &[(&str, &str)] = match path {
        "cost/estimates.ifcx" => &[("openaec::estimate", "openaec::cost::estimateItem")],
        "ground/foundation.ifcx" => &[("openaec::pilePlanInput", "openaec::foundation::pilePlan")],
        "planning/work-packages.ifcx" => &[("openaec::activity", "openaec::planning::activity")],
        "schemas/openaec-reference.ifcx" => &[
            ("openaec::activity", "openaec::planning::activity"),
            ("openaec::cost", "openaec::cost::costItem"),
        ],
        _ => return old == current,
    };
    let mut old: Value = serde_json::from_slice(old).unwrap();
    let mut current: Value = serde_json::from_slice(current).unwrap();
    if path == "schemas/openaec-reference.ifcx" {
        let schemas = old["schemas"].as_object_mut().unwrap();
        for (before, after) in renames {
            let schema = schemas.remove(*before).unwrap();
            assert!(schemas.insert((*after).into(), schema).is_none());
        }
    } else {
        let (before, after) = renames[0];
        for node in old["data"].as_array_mut().unwrap() {
            let attributes = node["attributes"].as_object_mut().unwrap();
            if let Some(value) = attributes.remove(before) {
                assert!(attributes.insert(after.into(), value).is_none());
            }
        }
    }
    if path == "ground/foundation.ifcx" {
        current["data"]
            .as_array_mut()
            .unwrap()
            .retain(|node| node["path"] != "/studios/opps/plan-view");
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
        assert!(studio_keys_match_archive(path, bytes, &files[path]), "Non-drawing domain changed: {path}");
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
