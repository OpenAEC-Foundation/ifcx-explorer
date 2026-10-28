use ifcx_project::{load_files, read_directory, seal_files};
#[test]
fn changing_an_upstream_model_marks_native_drawing_bindings_stale() {
    let root =
        std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../examples/reference-school");
    let mut files = read_directory(&root).unwrap();
    let drawing: serde_json::Value =
        serde_json::from_slice(&files["drawings/ground.ifcx"]).unwrap();
    let linked: std::collections::BTreeSet<_> = drawing["data"]
        .as_array()
        .unwrap()
        .iter()
        .flat_map(|n| {
            n["attributes"]["openaec::links"]
                .as_array()
                .into_iter()
                .flatten()
        })
        .filter_map(|l| l["target"].as_str())
        .collect();
    let mut architecture: serde_json::Value =
        serde_json::from_slice(&files["models/architecture.ifcx"]).unwrap();
    let element = architecture["data"]
        .as_array_mut()
        .unwrap()
        .iter_mut()
        .find(|n| {
            linked.contains(n["path"].as_str().unwrap())
                && n["attributes"].get("usd::usdgeom::mesh").is_some()
        })
        .unwrap();
    let x = &mut element["attributes"]["usd::usdgeom::mesh"]["points"][0][0];
    *x = serde_json::json!(x.as_f64().unwrap() + 0.01);
    files.insert(
        "models/architecture.ifcx".into(),
        serde_json::to_vec(&architecture).unwrap(),
    );
    let files = seal_files(
        "urn:openaec:reference:school",
        "urn:openaec:school:project",
        files,
    )
    .unwrap();
    let p = load_files(files).unwrap();
    assert!(p.warnings.iter().any(|w| w.code == "STALE_DERIVATION"
        && w.node
            .as_deref()
            .is_some_and(|id| id.starts_with("/bindings/bp21/"))));
    assert!(p.warnings.iter().any(|w| w.code == "STALE_DERIVATION"
        && w.node
            .as_deref()
            .is_some_and(|id| id.starts_with("/cad/d1/e"))));
}
#[test]
fn published_native_bp21_has_complete_owners_and_no_private_original_documents() {
    let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../examples/reference-school/drawings/ground.ifcx");
    let bytes = std::fs::read(path).unwrap();
    let text = std::str::from_utf8(&bytes).unwrap();
    for private in ["C:\\Users\\", "Julianalaan", "OwnerHistory", "@"] {
        assert!(!text.contains(private), "private field {private}");
    }
    let doc = ifccad::load_ifccad_bytes(&bytes, Default::default())
        .unwrap()
        .into_document();
    assert_eq!(doc.model.entities.len(), 2777);
    assert_eq!(doc.paper_layouts.len(), 1);
    assert_eq!(doc.paper_layouts[0].entities.len(), 1);
}
