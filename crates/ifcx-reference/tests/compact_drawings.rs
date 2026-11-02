use ifcx_project::{load_files, load_zip};
use ifcx_reference::building_files;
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
 for (path,bytes) in &archive.files {if !path.starts_with("drawings/")&&path!="manifest.json"&&path!="project.ifcx" && !["analysis/entrance.ifcx","calculations/illustrations.ifcx","schemas/openaec-building.ifcx","sources/register.ifcx"].contains(&path.as_str()) {assert_eq!(&files[path],bytes,"Non-drawing domain changed: {path}");}}
 assert!(!files.contains_key("analysis/entrance.ifcx"));
 assert!(files.contains_key("analysis/foundation-b1.ifcx"));
 assert_eq!(p.nodes.values().filter(|n|n.attributes.contains_key("openaec::formula")).count(),27);
 assert_eq!(p.nodes.values().filter(|n|n.attributes.contains_key("openaec::drawing")).count(),6);
 assert!(p.nodes.values().any(|n|n.path.starts_with("/cad/d2/")&&n.attributes.get("openaec::links").and_then(|v|v.as_array()).is_some_and(|links|links.iter().any(|l|l["relation"]=="annotates"&&l["target"].as_str().is_some_and(|s|s.starts_with("/spaces/1."))))));
 for (key,id) in [("upper-roof",4),("section-x",5),("section-y",6)] {
  assert!(!files.contains_key(&format!("drawings/{key}.ifcx")));assert!(!p.nodes.contains_key(&format!("/cad/d{id}")));
 }
 assert!(p.warnings.is_empty(),"{:?}",p.warnings);
}
