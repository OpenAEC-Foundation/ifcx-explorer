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

#[test]
fn immutable_session_has_small_drawing_descriptors_and_lazy_exact_sources() {
    use serde_json::{json, Value};
    let doc = |id: &str, imports: Value, data: Value| json!({"header":{"id":id,"ifcxVersion":"ifcx_alpha","dataVersion":"1","author":"test","timestamp":""},"imports":imports,"schemas":{},"data":data});
    let drawing = serde_json::to_vec(&doc("urn:cad", json!([]), json!([
        {"path":"/cad/d1","attributes":{"ifccad::drawing":{"lengthUnit":"mm"}}},
        {"path":"/cad/d1/e1","attributes":{"ifccad::entity":{},"ifccad::text":{},"openaec::drawingRef":"/cad/d1"}}
    ]))).unwrap();
    let root = serde_json::to_vec(&doc("urn:root", json!([{"uri":"urn:cad"}]), json!([]))).unwrap();
    let files = ifcx_project::seal_files("urn:project", "urn:root", [("project.ifcx".into(), root), ("drawing.ifcx".into(), drawing.clone())].into_iter().collect()).unwrap();
    let zip = ifcx_project::encode_zip(&files).unwrap();
    let mut session = ProjectSession::read(&zip).unwrap();
    let projection: Value = serde_json::from_str(&session.project_json().unwrap()).unwrap();
    assert!(session.project_json().is_err(), "The initial projection is transferred once; do not retain a duplicate graph.");
    let metadata = &projection["cadSources"]["/cad/d1"];
    assert_eq!(metadata["name"], "drawing.ifcx");
    assert_eq!(metadata["rich"], true);
    assert!(metadata.get("data").is_none());
    let source: Value = serde_json::from_str(&session.source_json("/cad/d1").unwrap()).unwrap();
    assert_eq!(STANDARD.decode(source["data"].as_str().unwrap()).unwrap(), drawing);
    assert_eq!(source["sha256"], metadata["sha256"]);
    assert!(session.source_json("/cad/d999").is_err());
    // Explicit overlays cannot authorize raw bytes that miss the composed value.
    let mut changed = files;
    let mut root: Value = serde_json::from_slice(&changed["project.ifcx"]).unwrap();
    root["header"]["openaecComposition"] = json!("overlay");
    root["data"] = json!([{"path":"/cad/d1","attributes":{"ifccad::drawing":{"lengthUnit":"cm"}}}]);
    changed.insert("project.ifcx".into(), serde_json::to_vec(&root).unwrap());
    let changed = ifcx_project::seal_files("urn:project", "urn:root", changed).unwrap();
    let mut session = ProjectSession::read(&ifcx_project::encode_zip(&changed).unwrap()).unwrap();
    assert!(session.source_json("/cad/d1").is_err());
    let projection: Value = serde_json::from_str(&session.project_json().unwrap()).unwrap();
    assert!(projection["cadSources"].get("/cad/d1").is_none());
}

#[test]
fn immutable_session_rejects_added_drawing_members_but_preserves_unrelated_additions() {
    let doc = |id: &str, imports: Value, data: Value| json!({"header":{"id":id,"ifcxVersion":"ifcx_alpha","dataVersion":"1","author":"test","timestamp":""},"imports":imports,"schemas":{},"data":data});
    let drawing = serde_json::to_vec(&doc("urn:cad", json!([]), json!([
        {"path":"/cad/d1","attributes":{"ifccad::drawing":{"lengthUnit":"mm"}}},
        {"path":"/cad/d1/e1","attributes":{"ifccad::entity":{},"openaec::drawingRef":"/cad/d1"}}
    ]))).unwrap();
    for (label, extra, allowed) in [
        ("canonical descendant", json!({"path":"/cad/d1/e999999","attributes":{"ifccad::entity":{},"openaec::drawingRef":"/cad/d1"}}), false),
        ("outside root with drawing reference", json!({"path":"/extra/entity","attributes":{"ifccad::entity":{},"openaec::drawingRef":"/cad/d1"}}), false),
        ("descendant without drawing reference", json!({"path":"/cad/d1/textStyle/999","attributes":{"ifccad::textStyle":{}}}), false),
        ("unrelated annotation", json!({"path":"/extra/annotation","attributes":{"openaec::annotation":{},"openaec::drawingRef":"/cad/d1"}}), true),
        ("different namespace", json!({"path":"/cad/d10/e999999","attributes":{"ifccad::entity":{},"openaec::drawingRef":"/cad/d10"}}), true),
    ] {
        let mut root = doc("urn:root", json!([{"uri":"urn:cad"}]), json!([extra]));
        root["header"]["openaecComposition"] = json!("overlay");
        let files = ifcx_project::seal_files("urn:project", "urn:root", [("project.ifcx".into(),serde_json::to_vec(&root).unwrap()),("drawing.ifcx".into(),drawing.clone())].into_iter().collect()).unwrap();
        let mut session = ProjectSession::read(&ifcx_project::encode_zip(&files).unwrap()).unwrap();
        let projection: Value = serde_json::from_str(&session.project_json().unwrap()).unwrap();
        assert_eq!(projection["cadSources"].get("/cad/d1").is_some(), allowed, "{label}");
        assert_eq!(session.source_json("/cad/d1").is_ok(), allowed, "{label}");
    }
}

#[test]
fn a_drawing_whose_entities_inherit_from_each_other_keeps_its_exact_source() {
    let doc = |id: &str, imports: Value, data: Value| json!({"header":{"id":id,"ifcxVersion":"ifcx_alpha","dataVersion":"1","author":"test","timestamp":""},"imports":imports,"schemas":{},"data":data});
    let drawing = serde_json::to_vec(&doc("urn:cad", json!([]), json!([
        {"path":"/cad/d1","attributes":{"ifccad::drawing":{"lengthUnit":"mm"}}},
        {"path":"/entity","attributes":{"ifccad::entity":{},"openaec::drawingRef":"/cad/d1"}},
        {"path":"/copy","inherits":{"entity":"/entity"}}
    ]))).unwrap();
    let root = serde_json::to_vec(&doc("urn:root", json!([{"uri":"urn:cad"}]), json!([]))).unwrap();
    let files = ifcx_project::seal_files("urn:project", "urn:root", [("project.ifcx".into(), root), ("drawing.ifcx".into(), drawing.clone())].into_iter().collect()).unwrap();
    let session = ProjectSession::read(&ifcx_project::encode_zip(&files).unwrap()).unwrap();
    let source: Value = serde_json::from_str(&session.source_json("/cad/d1").unwrap()).unwrap();
    assert_eq!(STANDARD.decode(source["data"].as_str().unwrap()).unwrap(), drawing);
}
