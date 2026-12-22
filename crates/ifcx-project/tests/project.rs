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

#[test]
fn document_observer_reuses_the_checked_parse_once_per_manifest_document() {
    let files = fixture();
    let mut observed = Vec::new();
    let p = ifcx_project::load_files_with_document_observer(files.clone(), |file, doc| {
        observed.push((file.path.clone(), doc.header.id.clone(), doc.data.len()));
    }).unwrap();
    assert_eq!(observed.len(), 4);
    assert_eq!(observed.iter().filter(|(path, _, _)| path == "a.ifcx").count(), 1);
    assert!(observed.iter().any(|(_, id, count)| id == "urn:test:a" && *count == 1));
    assert_eq!(serde_json::to_value(p).unwrap(), serde_json::to_value(load_files(files.clone()).unwrap()).unwrap());
    let mut from_zip = Vec::new();
    let z = ifcx_project::load_zip_with_document_observer(&encode_zip(&files).unwrap(), |file, _| from_zip.push(file.id.clone())).unwrap();
    assert_eq!(from_zip.len(), 4);
    assert_eq!(z.documents.len(), 4);
    let mut bad = files;
    bad.get_mut("a.ifcx").unwrap().push(b' ');
    let mut accepted_bad = false;
    assert!(ifcx_project::load_files_with_document_observer(bad, |file, _| {if file.path == "a.ifcx" {accepted_bad = true}}).is_err());
    assert!(!accepted_bad);
}

#[test]
fn source_equivalence_matches_exact_final_nodes_for_collisions_partial_overlays_and_restoration() {
    for mode in ["unchanged", "identical", "changed", "additional", "null", "child", "inherits", "partial", "restored"] {
        let mut files = fixture();
        let original: Value = serde_json::from_slice(&files["a.ifcx"]).unwrap();
        let mut incoming = original["data"][0].clone();
        match mode {
            "unchanged" => {},
            "identical" => {},
            "changed" | "restored" => incoming["attributes"]["test::name"] = json!("changed"),
            "additional" => incoming["foreignNode"] = json!(18),
            "null" => incoming["attributes"]["foreign::data"] = Value::Null,
            "child" => incoming["children"] = json!({"wall":"/wall"}),
            "inherits" => incoming["inherits"] = json!({"unused":null}),
            "partial" => incoming = json!({"path":"/wall","attributes":{"test::name":"wall"}}),
            _ => unreachable!(),
        }
        if mode != "unchanged" {
            edit(&mut files, "b.ifcx", |v| {v["header"]["openaecComposition"] = json!("overlay");v["data"] = json!([incoming]);});
        }
        if mode == "restored" {
            edit(&mut files, "project.ifcx", |v| {v["header"]["openaecComposition"] = json!("overlay");v["data"] = original["data"].clone();});
        }
        let files = seal(files);
        let p = load_files(files.clone()).unwrap();
        for (path, bytes) in &files {
            if path == "manifest.json" {continue;}
            let doc: ifcx_core::IfcxDocument = serde_json::from_slice(bytes).unwrap();
            let expected = doc.data.iter().all(|n| p.nodes.get(&n.path).is_some_and(|final_node| ifcx_project::node_fingerprint(n) == ifcx_project::node_fingerprint(final_node)));
            assert_eq!(p.source_equivalence[&doc.header.id], expected, "{mode}: {path}");
        }
    }
    let mut files = fixture();
    files.insert("unused.ifcx".into(), serde_json::to_vec(&doc("urn:test:unused", &[], json!([{"path":"/unseen"}]))).unwrap());
    let p = load_files(seal(files)).unwrap();
    assert!(!p.source_equivalence.contains_key("urn:test:unused"));
}

const RELEASE: &str =
    "https://github.com/OpenAEC-Foundation/ifcx-schema/releases/download/v2026.52.1/openaec.ifcx";
fn with_release(ifccad: Value, imported_first: bool) -> Files {
    let mut files = fixture();
    let mut release = doc(RELEASE, &[], json!([]));
    release["schemas"] = json!({
        "test::target": {"value": {"dataType": "Reference"}},
        "ifccad::drawing": {"value": {"dataType": "String"}}
    });
    files.insert("openaec.ifcx".into(), serde_json::to_vec(&release).unwrap());
    edit(&mut files, "common.ifcx", |d| d["schemas"]["ifccad::drawing"] = json!({"value": ifccad}));
    edit(&mut files, "a.ifcx", |d| {
        d["imports"] = if imported_first {
            json!([{"uri": RELEASE}, {"uri": "urn:test:common"}])
        } else {
            json!([{"uri": "urn:test:common"}, {"uri": RELEASE}])
        };
        d["data"][0]["attributes"]["ifccad::drawing"] = json!(1);
    });
    files
}
#[test]
fn the_profile_a_package_brings_itself_decides_over_the_ifccad_part_of_the_release() {
    for imported_first in [true, false] {
        let own = with_release(json!({"dataType": "Integer"}), imported_first);
        load_files(seal(own.clone())).unwrap();
        // Only IFCCAD: any other name with two meanings is still refused.
        let mut other = own;
        edit(&mut other, "common.ifcx", |d| d["schemas"]["test::target"]["value"]["dataType"] = json!("String"));
        assert_eq!(load_files(seal(other)).unwrap_err().code, "SCHEMA_CONFLICT");
    }
}
#[test]
fn two_releases_or_two_own_profiles_that_differ_on_ifccad_are_still_refused() {
    let own = with_release(json!({"dataType": "Integer"}), true);
    load_files(seal(own.clone())).unwrap();
    let conflict = |files: Files| {
        let e = load_files(seal(files)).unwrap_err();
        assert_eq!(e.code, "SCHEMA_CONFLICT");
        assert!(e.message.contains("ifccad::drawing"), "{}", e.message);
    };
    let mut profiles = own.clone();
    edit(&mut profiles, "b.ifcx", |d| {
        d["schemas"]["ifccad::drawing"] = json!({"value": {"dataType": "Boolean"}})
    });
    conflict(profiles);
    let newer = RELEASE.replace("2026.52.1", "2026.53.0");
    let mut release = doc(&newer, &[], json!([]));
    release["schemas"] = json!({"ifccad::drawing": {"value": {"dataType": "Real"}}});
    let mut releases = own;
    releases.insert("newer.ifcx".into(), serde_json::to_vec(&release).unwrap());
    edit(&mut releases, "b.ifcx", |d| {
        d["imports"].as_array_mut().unwrap().push(json!({"uri": newer}))
    });
    conflict(releases);
}
#[test]
fn the_import_names_the_schema_version_and_a_different_header_warns() {
    assert!(load_files(fixture()).unwrap().schema_versions.is_empty());
    let mut files = fixture();
    edit(&mut files, "b.ifcx", |d| d["header"]["openaecSchema"] = json!("2026.52.0"));
    let p = load_files(seal(files)).unwrap();
    assert_eq!(p.schema_versions, ["2026.52.0"]);
    assert!(!p.warnings.iter().any(|w| w.code == "SCHEMA_VERSION_MISMATCH"));
    let mut files = with_release(json!({"dataType": "Integer"}), true);
    edit(&mut files, "a.ifcx", |d| d["header"]["openaecSchema"] = json!("2026.52.0"));
    let p = load_files(seal(files)).unwrap();
    assert_eq!(p.schema_versions, ["2026.52.1"]);
    assert_eq!(p.warnings.iter().filter(|w| w.code == "SCHEMA_VERSION_MISMATCH").count(), 1);
}
