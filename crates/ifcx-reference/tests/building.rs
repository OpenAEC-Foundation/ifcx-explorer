use ifcx_project::{encode_zip, load_files, load_zip};
use ifcx_reference::building_files;
use std::collections::BTreeSet;
#[test]
fn full_building_keeps_the_complete_source_inventory_and_real_hierarchy() {
    let p = load_files(building_files().unwrap()).unwrap();
    let elements: Vec<_> = p
        .nodes
        .values()
        .filter(|n| n.attributes.contains_key("openaec::reference::elementRole"))
        .collect();
    assert_eq!(elements.len(), 2848);
    assert!(!p.nodes.values().any(|node| node.attributes.contains_key("openaec::element")));
    let schemas: serde_json::Value = serde_json::from_slice(&p.files["schemas/openaec.ifcx"]).unwrap();
    assert!(schemas["schemas"].get("openaec::element").is_none());
    assert!(elements.iter().any(|node| {
        node.attributes["bsi::ifc::class"]["code"] != node.attributes["openaec::provenance"]["sourceClass"]
    }));

    assert_eq!(
        elements
            .iter()
            .filter(|n| n.attributes.contains_key("usd::usdgeom::mesh"))
            .count(),
        2746
    );
    assert_eq!(
        elements
            .iter()
            .filter(|n| n.attributes["openaec::reference::elementRole"] == "assembly")
            .count(),
        102
    );
    for (id, height) in [
        ("ground", 0.),
        ("first", 3.32),
        ("roof", 6.9),
        ("upper-roof", 8.75),
    ] {
        assert_eq!(
            p.nodes[&format!("/storeys/{id}")].attributes["openaec::spatial"]["elevationM"],
            height
        );
    }
    for (attr, count) in [
        ("openaec::space", 37),
        ("openaec::type", 762),
        ("openaec::material", 69),
        ("openaec::opening", 321),
        ("openaec::system", 63),
    ] {
        assert_eq!(
            p.nodes
                .values()
                .filter(|n| n.attributes.contains_key(attr))
                .count(),
            count,
            "{attr}"
        );
    }
    assert!(p.warnings.is_empty(), "{:?}", p.warnings);
}
#[test]
fn foundation_keeps_source_piles_and_actual_cpt_profiles() {
    let p = load_files(building_files().unwrap()).unwrap();
    for (status, count) in [("planned", 36), ("existing", 35)] {
        let piles: Vec<_> = p
            .nodes
            .values()
            .filter(|n| {
                n.attributes.get("bsi::ifc::class").is_some_and(|v| v["code"] == "IfcPile")
                    && n.attributes.get("openaec::reference::phase").is_some_and(|v| v == status)
            })
            .collect();
        assert_eq!(piles.len(), count);
        assert!(piles
            .iter()
            .all(|n| n.attributes.contains_key("openaec::foundation::pile") == (status == "planned")));
    }
    assert_eq!(
        p.nodes
            .values()
            .filter(|n| n.attributes.contains_key("openaec::explorer::cptProfile"))
            .count(),
        6
    );
    assert_eq!(
        p.nodes["/ground/sounding-4"].attributes["openaec::explorer::cptProfile"]["groundElevationM"],
        1.94
    );
    assert!(
        p.nodes["/ground/sounding-1"].attributes["openaec::explorer::cptProfile"]["samples"]
            .as_array()
            .unwrap()
            .len()
            > 1000
    );
}
#[test]
fn measured_openings_and_doors_carry_their_size_and_operation() {
    let p = load_files(building_files().unwrap()).unwrap();
    let mut sized = 0;
    for n in p.nodes.values().filter(|n| n.attributes.contains_key("openaec::opening")) {
        let size: Vec<_> = ["Width", "Height", "Depth"]
            .iter()
            .filter_map(|name| n.attributes.get(&format!("bsi::ifc::prop::{name}")))
            .collect();
        if size.is_empty() {
            continue;
        }
        sized += 1;
        assert!(n.attributes["openaec::opening"]["fills"].as_array().unwrap().is_empty());
        assert_eq!(size.len(), 3, "{}", n.path);
        assert!(size.iter().all(|v| v.as_f64().is_some_and(|v| v > 0. && v < 10.)));
    }
    assert_eq!(sized, 44);
    for (operation, count) in [("SINGLE_SWING_LEFT", 17), ("SINGLE_SWING_RIGHT", 6)] {
        let doors: Vec<_> = p
            .nodes
            .values()
            .filter(|n| n.attributes.get("bsi::ifc::prop::OperationType").is_some_and(|v| v == operation))
            .collect();
        assert_eq!(doors.len(), count);
        assert!(doors.iter().all(|n| n.attributes["bsi::ifc::class"]["code"] == "IfcDoor"));
    }
}
#[test]
fn domains_cover_physical_leaves_without_billing_assemblies_or_existing_piles() {
    let p = load_files(building_files().unwrap()).unwrap();
    let mut billed = BTreeSet::new();
    for link in p.links.iter().filter(|l| l.relation == "costs") {
        assert!(
            billed.insert(&link.target),
            "duplicate estimate for {}",
            link.target
        );
        let attrs = &p.nodes[&link.target].attributes;
        assert_ne!(attrs["openaec::reference::elementRole"], "assembly");
        assert_ne!(attrs["openaec::reference::phase"], "existing");
    }
    assert!(billed.len() > 2000);
    let drawings: Vec<_> = p
        .nodes
        .values()
        .filter(|n| n.attributes.contains_key("openaec::drawing"))
        .collect();
    assert!(drawings.len() >= 4);
    assert!(p
        .nodes
        .values()
        .any(|n| n.attributes.contains_key("openaec::formula")));
    assert!(p
        .nodes
        .values()
        .any(|n| n.attributes.contains_key("openaec::analysisMember")));
}
#[test]
fn full_project_is_reproducible_and_packaged_without_private_documents() {
    let files = building_files().unwrap();
    assert_eq!(files, building_files().unwrap());
    assert!(files
        .keys()
        .all(|p| p == "manifest.json" || p.ends_with(".ifcx")));
    let p = load_files(files.clone()).unwrap();
    let zip = encode_zip(&files).unwrap();
    assert_eq!(load_zip(&zip).unwrap().nodes.len(), p.nodes.len());
    assert!(zip.len() < 64 * 1024 * 1024);
}
