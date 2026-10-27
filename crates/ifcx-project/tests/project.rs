use ifcx_project::{encode_zip, load_files, load_zip, Files};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};

fn doc(id: &str, imports: &[&str], data: Value) -> Value {
    json!({"header":{"id":id,"ifcxVersion":"ifcx_alpha","dataVersion":"1","author":"test","timestamp":"2026-10-26T00:00:00Z"},"imports":imports.iter().map(|s|json!({"uri":s})).collect::<Vec<_>>(),"schemas":{},"data":data})
}
fn seal(mut files: Files) -> Files {
    files.remove("manifest.json");
    let entries=files.iter().map(|(path,bytes)|json!({"path":path,"id":serde_json::from_slice::<Value>(bytes).unwrap()["header"]["id"],"profile":"ifcx-alpha","sha256":format!("{:x}",Sha256::digest(bytes))})).collect::<Vec<_>>();
    files.insert("manifest.json".into(),serde_json::to_vec(&json!({"format":"openaec-ifcx-project","version":"0.1","projectId":"urn:test:project","entrypoint":"urn:test:root","requiredProfiles":["openaec-reference:0.1"],"files":entries})).unwrap());
    files
}
fn fixture() -> Files {
    let root = doc(
        "urn:test:root",
        &["urn:test:a", "urn:test:b"],
        json!([{"path":"/project","children":{"wall":"/wall"}}]),
    );
    let a = doc(
        "urn:test:a",
        &["urn:test:common"],
        json!([{"path":"/wall","attributes":{"test::name":"wall","foreign::data":{"keep":[null,0,false]}} ,"foreignNode":17}]),
    );
    let b = doc(
        "urn:test:b",
        &["urn:test:common"],
        json!([{"path":"/link","attributes":{"test::target":"/wall"}}]),
    );
    let mut common = doc("urn:test:common", &[], json!([]));
    common["schemas"] = json!({"test::target":{"value":{"dataType":"Reference"}}});
    seal(
        [
            ("project.ifcx", root),
            ("a.ifcx", a),
            ("b.ifcx", b),
            ("common.ifcx", common),
        ]
        .into_iter()
        .map(|(p, d)| (p.into(), serde_json::to_vec(&d).unwrap()))
        .collect(),
    )
}
fn edit(files: &mut Files, path: &str, f: impl FnOnce(&mut Value)) {
    let mut d: Value = serde_json::from_slice(&files[path]).unwrap();
    f(&mut d);
    files.insert(path.into(), serde_json::to_vec(&d).unwrap());
}

#[test]
fn shared_imports_are_composed_once_before_the_importer() {
    let p = load_files(fixture()).unwrap();
    assert_eq!(
        p.documents,
        vec![
            "urn:test:common",
            "urn:test:a",
            "urn:test:b",
            "urn:test:root"
        ]
    );
    assert_eq!(p.nodes["/wall"].additional["foreignNode"], 17);
    assert_eq!(
        p.nodes["/wall"].attributes["foreign::data"]["keep"],
        json!([null, 0, false])
    );
}
#[test]
fn changed_bytes_fail_before_graph_loading() {
    let mut f = fixture();
    f.get_mut("a.ifcx").unwrap().push(b' ');
    assert_eq!(load_files(f).unwrap_err().code, "CHECKSUM_MISMATCH");
}
#[test]
fn missing_typed_target_is_rejected() {
    let mut f = fixture();
    edit(&mut f, "b.ifcx", |v| {
        v["data"][0]["attributes"]["test::target"] = json!("/missing")
    });
    assert_eq!(load_files(seal(f)).unwrap_err().code, "MISSING_REFERENCE");
}
#[test]
fn missing_import_is_rejected() {
    let mut f = fixture();
    edit(&mut f, "b.ifcx", |v| {
        v["imports"] = json!([{"uri":"urn:missing"}])
    });
    assert_eq!(load_files(seal(f)).unwrap_err().code, "MISSING_IMPORT");
}
#[test]
fn import_cycles_do_not_become_partial_success() {
    let mut f = fixture();
    edit(&mut f, "common.ifcx", |v| {
        v["imports"] = json!([{"uri":"urn:test:root"}])
    });
    assert_eq!(load_files(seal(f)).unwrap_err().code, "IMPORT_CYCLE");
}
#[test]
fn duplicate_document_identity_is_rejected() {
    let mut f = fixture();
    edit(&mut f, "b.ifcx", |v| {
        v["header"]["id"] = json!("urn:test:a")
    });
    assert_eq!(load_files(seal(f)).unwrap_err().code, "DUPLICATE_DOCUMENT");
}
#[test]
fn unsafe_paths_are_rejected() {
    let mut f = fixture();
    let b = f.remove("b.ifcx").unwrap();
    f.insert("../b.ifcx".into(), b);
    assert_eq!(load_files(seal(f)).unwrap_err().code, "UNSAFE_PATH");
}
#[test]
fn conflicting_authors_need_an_explicit_overlay() {
    let mut f = fixture();
    edit(&mut f, "b.ifcx", |v| {
        v["data"] = json!([{"path":"/wall","attributes":{"test::name":"new"}}])
    });
    assert_eq!(
        load_files(seal(f.clone())).unwrap_err().code,
        "OWNERSHIP_CONFLICT"
    );
    edit(&mut f, "b.ifcx", |v| {
        v["header"]["openaecComposition"] = json!("overlay")
    });
    assert_eq!(
        load_files(seal(f)).unwrap().nodes["/wall"].attributes["test::name"],
        "new"
    );
}
#[test]
fn unknown_required_profile_is_rejected() {
    let mut f = fixture();
    edit(&mut f, "manifest.json", |v| {
        v["requiredProfiles"] = json!(["future:99"])
    });
    assert_eq!(load_files(f).unwrap_err().code, "UNSUPPORTED_PROFILE");
}
#[test]
fn zip_and_loose_files_have_the_same_project() {
    let f = fixture();
    let packed = encode_zip(&f).unwrap();
    assert_eq!(packed, encode_zip(&f).unwrap());
    assert_eq!(
        serde_json::to_value(load_zip(&packed).unwrap()).unwrap(),
        serde_json::to_value(load_files(f).unwrap()).unwrap()
    );
}

#[test]
fn explicit_import_integrity_cannot_be_silently_ignored() {
    let mut f = fixture();
    edit(&mut f, "a.ifcx", |v| {
        v["imports"][0]["integrity"] = json!(format!("sha256:{}", "0".repeat(64)))
    });
    assert_eq!(
        load_files(seal(f)).unwrap_err().code,
        "IMPORT_INTEGRITY_MISMATCH"
    );
}
