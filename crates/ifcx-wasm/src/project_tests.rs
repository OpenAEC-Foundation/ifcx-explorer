use super::*;
#[test]
fn cad_sources_retain_verified_original_bytes_and_reject_unapplied_composition() {
    let root =
        std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../examples/reference-school");
    let mut project =
        ifcx_project::load_files(ifcx_project::read_directory(&root).unwrap()).unwrap();
    let sources = native_cad_sources(&project);
    let source = &sources["/cad/d1"];
    use base64::Engine;
    assert_eq!(
        base64::engine::general_purpose::STANDARD
            .decode(source["data"].as_str().unwrap())
            .unwrap(),
        project.files["drawings/ground.ifcx"]
    );
    assert_eq!(source["name"], "ground.ifcx");
    assert_eq!(source["rich"], true);
    assert_eq!(
        source["sha256"],
        project
            .manifest
            .files
            .iter()
            .find(|f| f.path == "drawings/ground.ifcx")
            .unwrap()
            .sha256
    );
    project
        .nodes
        .get_mut("/cad/d1")
        .unwrap()
        .attributes
        .insert("openaec::label".into(), serde_json::json!("overlay label"));
    assert!(native_cad_sources(&project).get("/cad/d1").is_none());
}
