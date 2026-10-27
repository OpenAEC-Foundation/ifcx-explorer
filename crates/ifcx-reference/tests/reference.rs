use ifcx_project::{encode_zip, load_files, load_zip, node_fingerprint, seal_files};
use ifcx_reference::reference_files;
use serde_json::Value;

#[test]
fn entrance_keeps_source_geometry_and_one_physical_beam() {
    let p = load_files(reference_files().unwrap()).unwrap();
    for (i, expected) in [
        (1, [5200, -2700]),
        (2, [0, 0]),
        (3, [2700, 0]),
        (4, [4700, 0]),
        (5, [5200, 0]),
    ] {
        assert_eq!(
            p.nodes[&format!("/analysis/n{i}")].attributes["openaec::analysisNode"]["position"],
            serde_json::json!(expected)
        );
    }
    for (i, length) in [(1, 2700), (2, 4700), (3, 500)] {
        assert_eq!(
            p.nodes[&format!("/analysis/m{i}")].attributes["openaec::analysisMember"]["lengthMm"],
            length
        );
    }
    assert_eq!(
        p.nodes["/analysis/n1"].attributes["openaec::analysisNode"]["position"],
        serde_json::json!([5200, -2700])
    );
    assert_eq!(
        p.nodes["/analysis/n3"].attributes["openaec::analysisNode"]["position"],
        serde_json::json!([2700, 0])
    );
    let members = p
        .nodes
        .values()
        .filter(|n| n.attributes.contains_key("openaec::analysisMember"))
        .count();
    assert_eq!(members, 3);
    let segments = p
        .links
        .iter()
        .filter(|l| l.target == "/model/beam" && l.relation == "analyses")
        .count();
    assert_eq!(segments, 2);
    let qty = &p.nodes["/quantities/beam-mass"].attributes["openaec::quantity"];
    assert!((qty["value"].as_f64().unwrap() - 235.56).abs() < 1e-9);
    assert_eq!(
        p.nodes["/model/beam"].attributes["openaec::member"]["lengthMm"],
        5200
    );
    assert!(
        (p.nodes["/quantities/column-mass"].attributes["openaec::quantity"]["value"]
            .as_f64()
            .unwrap()
            - 18.9)
            .abs()
            < 1e-9
    );
}

#[test]
fn each_physical_member_has_real_cross_domain_links() {
    let p = load_files(reference_files().unwrap()).unwrap();
    for physical in ["/model/beam", "/model/column"] {
        for relation in [
            "depicts",
            "analyses",
            "checks",
            "quantifies",
            "costs",
            "schedules",
            "documents",
        ] {
            assert!(
                p.links
                    .iter()
                    .any(|l| l.target == physical && l.relation == relation),
                "{physical}: missing {relation}"
            );
        }
    }
    assert!(p
        .files
        .keys()
        .all(|p| p == "manifest.json" || p.ends_with(".ifcx")));
    let zip = encode_zip(&p.files).unwrap();
    assert_eq!(load_zip(&zip).unwrap().nodes.len(), p.nodes.len());
}

#[test]
fn generation_is_deterministic_and_example_costs_are_reproducible() {
    let a = reference_files().unwrap();
    assert_eq!(a, reference_files().unwrap());
    let p = load_files(a).unwrap();
    assert!(
        p.warnings.is_empty(),
        "fresh project has warnings: {:?}",
        p.warnings
    );
    let cost = &p.nodes["/cost/beam"].attributes["openaec::cost"];
    assert_eq!(cost["status"], "example");
    assert!((cost["totalEur"].as_f64().unwrap() - 1177.8).abs() < 1e-9);
    assert_eq!(
        p.nodes["/planning/steel"].attributes["openaec::activity"]["status"],
        "example"
    );
}

#[test]
fn changed_input_marks_recorded_derivations_stale() {
    let mut files = reference_files().unwrap();
    let mut model: Value = serde_json::from_slice(&files["modellen/entree.ifcx"]).unwrap();
    let beam = model["data"]
        .as_array_mut()
        .unwrap()
        .iter_mut()
        .find(|n| n["path"] == "/model/beam")
        .unwrap();
    beam["attributes"]["openaec::member"]["lengthMm"] = serde_json::json!(5300);
    files.insert(
        "modellen/entree.ifcx".into(),
        serde_json::to_vec_pretty(&model).unwrap(),
    );
    let files = seal_files(
        "urn:openaec:reference:entrance",
        "urn:openaec:reference:project",
        files,
    )
    .unwrap();
    let p = load_files(files).unwrap();
    assert!(p.warnings.iter().any(
        |d| d.code == "STALE_DERIVATION" && d.node.as_deref() == Some("/quantities/beam-mass")
    ));
    assert!(!node_fingerprint(&p.nodes["/model/beam"]).is_empty());
}

#[test]
fn checked_in_files_and_zip_match_the_generator_exactly() {
    let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures");
    let files = reference_files().unwrap();
    for (path, bytes) in &files {
        assert_eq!(
            &std::fs::read(root.join("entrance").join(path)).unwrap(),
            bytes,
            "{path}"
        );
    }
    assert_eq!(
        encode_zip(&files).unwrap(),
        std::fs::read(root.join("entrance.ifcx.zip")).unwrap()
    );
}
