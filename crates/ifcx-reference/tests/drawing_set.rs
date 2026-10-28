use ifcx_project::load_files;
use ifcx_reference::building_files;
#[test]
fn connected_source_sheets_keep_all_views_dimensions_and_model_identities() {
    let p = load_files(building_files().unwrap()).unwrap();
    for (id, name, views, linear, angular) in [
        (7, "pp21", 2, 47, 0),
        (8, "cp21", 14, 257, 2),
        (9, "bds21", 5, 76, 1),
    ] {
        let root = &p.nodes[&format!("/cad/d{id}")];
        let report = &root.attributes["openaec::annotation"]["report"];
        assert_eq!(report["technicalViewports"], views);
        assert_eq!(report["inventory"]["linearDimensions"], linear);
        assert_eq!(report["inventory"]["angularDimensions"], angular);
        assert!(
            report["distinctModelObjects"].as_u64().unwrap() > 30,
            "{name}"
        );
        let angle_nodes: Vec<_> = p
            .nodes
            .values()
            .filter(|n| {
                n.path.starts_with(&format!("/cad/d{id}/"))
                    && n.attributes
                        .get("openaec::measurement")
                        .is_some_and(|m| m["sourceType"] == "Angular3Pt")
            })
            .collect();
        assert_eq!(angle_nodes.len(), angular as usize);
        for angle in angle_nodes {
            let geometry = &angle.attributes["openaec::measurement"]["sourceGeometry"];
            assert_eq!(geometry["unit"], "mm");
            for point in [
                "first_point",
                "second_point",
                "angle_vertex",
                "definition_point",
            ] {
                for axis in ["x", "y", "z"] {
                    assert!(geometry["definition"][point][axis].is_number());
                }
            }
        }
        for node in p
            .nodes
            .values()
            .filter(|n| n.path.starts_with(&format!("/cad/d{id}/")))
        {
            for link in node
                .attributes
                .get("openaec::links")
                .and_then(|v| v.as_array())
                .into_iter()
                .flatten()
            {
                let target = link["target"].as_str().unwrap();
                assert!(p.nodes.contains_key(target), "{target}");
            }
        }
    }
    let pp = &p.nodes["/cad/d7"].attributes["openaec::annotation"]["report"];
    assert!(pp["linkedPileAnnotations"].as_u64().unwrap() >= 72);
    assert_eq!(
        p.nodes
            .values()
            .filter(|n| n.attributes.contains_key("openaec::drawing"))
            .count(),
        9
    );
    assert!(p.warnings.is_empty(), "{:?}", p.warnings);
}
