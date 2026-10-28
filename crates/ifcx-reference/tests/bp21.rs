use ifcx_project::load_files;
use ifcx_reference::building_files;
#[test]
fn bp21_preserves_original_dimensions_grids_and_source_placement_with_model_links() {
    let p = load_files(building_files().unwrap()).unwrap();
    let attrs = &p.nodes["/cad/d1"].attributes;
    assert_eq!(attrs["openaec::drawing"]["kind"], "source-plan");
    assert!(!attrs.contains_key("openaec::cadPreview"));
    let report = &attrs["openaec::annotation"]["report"];
    assert_eq!(report["inventory"]["sourceDimensions"], 116);
    assert_eq!(report["registration"]["controlCount"], 17);
    assert!(report["registration"]["maxResidualMm"].as_f64().unwrap() < 0.01);
    let dims: Vec<_> = p
        .nodes
        .values()
        .filter(|n| n.path.starts_with("/cad/d1/") || n.path.starts_with("/grids/bp21/"))
        .filter(|n| n.attributes.contains_key("ifccad::dimension"))
        .collect();
    assert_eq!(dims.len(), 116);
    let d = dims
        .iter()
        .find(|n| {
            (n.attributes["openaec::measurement"]["value"]
                .as_f64()
                .unwrap()
                - 6600.)
                .abs()
                < 1e-6
        })
        .unwrap();
    let source = &d.attributes["openaec::measurement"]["witnessPointsSourceMm"];
    assert!((source[0][0].as_f64().unwrap() + 41190.).abs() < 1e-6);
    assert!((source[1][0].as_f64().unwrap() + 34590.).abs() < 1e-6);
    for axis in ["A", "B"] {
        assert!(p.links.iter().any(|l| l.source == d.path
            && l.relation == "measures"
            && l.target == format!("/grids/bp21/{axis}")));
    }
    assert!(p.nodes.contains_key("/grids/bp21/Y3"));
    assert_eq!(
        p.nodes
            .values()
            .filter(|n| n.path.starts_with("/cad/d1/") || n.path.starts_with("/grids/bp21/"))
            .filter(|n| n
                .attributes
                .get("openaec::annotation")
                .is_some_and(|a| a["kind"] == "grid-axis"))
            .count(),
        12
    );
    // Full original curve parameters remain in the exact immutable archive.
    let archive=ifcx_project::load_zip(include_bytes!("../../../examples/archives/full-source-drawings/reference-school.ifcx.zip")).unwrap();
    assert_eq!(archive.nodes.values().filter(|n|n.path.starts_with("/cad/d1/") && n.attributes.get("openaec::annotation").is_some_and(|a|a.get("sourceCurve").is_some())).count(),587);
    assert_eq!(
        p.links
            .iter()
            .filter(|l| l.relation == "annotates" && l.target.starts_with("/spaces/0."))
            .map(|l| &l.target)
            .collect::<std::collections::BTreeSet<_>>()
            .len(),
        20
    );
    assert!(p.links.iter().any(|l| l.source.starts_with("/cad/d1/e")
        && l.target.starts_with("/elements/")
        && l.relation == "depicts"));
    let vp = p
        .nodes
        .values()
        .filter(|n| n.path.starts_with("/cad/d1/") || n.path.starts_with("/grids/bp21/"))
        .find_map(|n| n.attributes.get("ifccad::viewport"))
        .unwrap();
    assert!(
        (vp["view"]["height"].as_f64().unwrap() / vp["frame"]["height"].as_f64().unwrap() - 50.)
            .abs()
            < 1e-8
    );
    assert!(p.warnings.is_empty(), "{:?}", p.warnings);
}
