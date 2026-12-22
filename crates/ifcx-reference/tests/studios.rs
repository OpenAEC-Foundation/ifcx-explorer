use ifcx_project::load_files;
use ifcx_reference::building_files;
#[test]
fn studio_pile_inputs_are_linked_and_synthetic_values_are_explicit() {
 let p=load_files(building_files().unwrap()).unwrap();
    let example = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../examples/reference-school");
    for path in [
        "schemas/openaec-building.ifcx",
        "schemas/openaec-reference.ifcx",
        "planning/work-packages.ifcx",
        "cost/estimates.ifcx",
        "ground/foundation.ifcx",
        "drawings/pp21.ifcx",
    ] {
        let published = std::fs::read(example.join(path)).unwrap();
        assert!(p.files[path] == published, "Generated Studio data differs from {path}");
    }
    let release: serde_json::Value =
        serde_json::from_str(include_str!("../schemas/studios.json")).unwrap();
    let definitions: Vec<serde_json::Value> = ["openaec-reference", "openaec-building"]
        .iter()
        .map(|name| serde_json::from_slice(&p.files[&format!("schemas/{name}.ifcx")]).unwrap())
        .collect();
    for (key, expected) in release["schemas"].as_object().unwrap() {
        let matches: Vec<_> = definitions
            .iter()
            .filter_map(|doc| doc["schemas"].get(key))
            .collect();
        assert_eq!(matches, [expected], "Studio schema mismatch for {key}");
        assert!(p.nodes.values().any(|entry| entry.attributes.contains_key(key))
            || key == "openaec::cost::costItem", "No school data for {key}");
    }
    assert!(p.warnings.is_empty(), "{:?}", p.warnings);
 let input=&p.nodes["/ground/pile-plan-integration"].attributes["openaec::foundation::pilePlan"];
 assert_eq!(input["loads"].as_array().unwrap().len(),36);
 assert_eq!(input["excludedExistingPiles"],35);
 for l in input["loads"].as_array().unwrap(){assert_eq!(p.nodes[l["element"].as_str().unwrap()].attributes["openaec::pile"]["status"],"planned");assert!(l["designLoadKn"].as_f64().unwrap()>0.);}
 assert_eq!(input["cpts"].as_array().unwrap().len(),6);
 assert_eq!(input["capacities"].as_array().unwrap().len(),108);
 assert!(input["capacities"].as_array().unwrap().iter().all(|r|r["status"]=="synthetic-integration-test"));
}
