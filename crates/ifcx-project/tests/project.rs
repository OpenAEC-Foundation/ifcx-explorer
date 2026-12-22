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
        let p = load_files(seal(own)).unwrap();
        assert!(!p.warnings.iter().any(|w| w.code == "SCHEMA_REDEFINED"));
    }
}
#[test]
fn the_release_decides_what_its_other_names_mean_and_each_document_is_named_once() {
    for imported_first in [true, false] {
        let mut files = with_release(json!({"dataType": "Integer"}), imported_first);
        edit(&mut files, "openaec.ifcx", |d| {
            d["schemas"]["test::size"] = json!({"value": {"dataType": "Real"}})
        });
        // Looser, stricter and equal copies; `b` does not import the release itself.
        edit(&mut files, "common.ifcx", |d| {
            d["schemas"]["test::target"] = json!({"value": {"dataType": "Object"}});
            d["schemas"]["test::size"] = json!({"value": {"dataType": "String"}});
        });
        edit(&mut files, "b.ifcx", |d| {
            d["schemas"]["test::target"] = json!({"value": {"dataType": "String"}});
            d["schemas"]["test::size"] = json!({"value": {"dataType": "Real"}});
            d["data"][0]["attributes"]["test::size"] = json!(1.5);
        });
        let p = load_files(seal(files.clone())).unwrap();
        // Still a reference, as the release says.
        assert!(p.links.iter().any(|l| l.relation == "test::target" && l.target == "/wall"));
        let redefined: Vec<_> = p.warnings.iter().filter(|w| w.code == "SCHEMA_REDEFINED")
            .map(|w| w.message.as_str()).collect();
        assert_eq!(redefined.len(), 2, "{redefined:?}");
        assert!(redefined[0].starts_with("urn:test:b: ") && redefined[0].ends_with(" for test::target"));
        assert!(redefined[1].starts_with("urn:test:common: ") && redefined[1].ends_with(" for test::size, test::target"));

        // The values are held against the release, not against the definition next to them.
        edit(&mut files, "b.ifcx", |d| d["data"][0]["attributes"]["test::size"] = json!("1.5"));
        let e = load_files(seal(files)).unwrap_err();
        assert_eq!(e.code, "SCHEMA_VALUE");
        assert!(e.message.contains("test::size"), "{}", e.message);
    }
}
#[test]
fn a_name_that_no_release_holds_still_has_one_definition() {
    let mut files = with_release(json!({"dataType": "Integer"}), true);
    edit(&mut files, "common.ifcx", |d| d["schemas"]["studio::own"] = json!({"value": {"dataType": "Real"}}));
    edit(&mut files, "b.ifcx", |d| d["schemas"]["studio::own"] = json!({"value": {"dataType": "Object"}}));
    let e = load_files(seal(files)).unwrap_err();
    assert_eq!((e.code.as_str(), e.message.contains("studio::own")), ("SCHEMA_CONFLICT", true));
}
#[test]
fn two_own_profiles_that_differ_are_still_refused() {
    let mut files = with_release(json!({"dataType": "Integer"}), true);
    load_files(seal(files.clone())).unwrap();
    edit(&mut files, "b.ifcx", |d| {
        d["schemas"]["ifccad::drawing"] = json!({"value": {"dataType": "Boolean"}})
    });
    let e = load_files(seal(files)).unwrap_err();
    assert_eq!((e.code.as_str(), e.message.contains("ifccad::drawing")), ("SCHEMA_CONFLICT", true));
}
fn differences(p: &ifcx_project::LoadedProject) -> Vec<&str> {
    p.warnings.iter().filter(|w| w.code == "SCHEMA_RELEASES_DIFFER").map(|w| w.message.as_str()).collect()
}
#[test]
fn the_newest_release_that_holds_a_name_decides_what_it_means() {
    // 2026.9.0 is older than 2026.52.1, although it sorts after it as text.
    for (other, newest) in [("2026.53.0", "2026.53.0"), ("2026.9.0", "2026.52.1")] {
        for other_first in [true, false] {
            let uri = RELEASE.replace("2026.52.1", other);
            let mut release = doc(&uri, &[], json!([]));
            release["schemas"] = json!({
                "test::target": {"value": {"dataType": "Reference"}},
                "test::size": {"value": {"dataType": "String"}},
                "test::other": {"value": {"dataType": "Integer"}},
                "ifccad::extra": {"value": {"dataType": "String"}},
                // Not in the warning: the profile the package brings decides.
                "ifccad::drawing": {"value": {"dataType": "Real"}}
            });
            let mut files = with_release(json!({"dataType": "Integer"}), true);
            files.insert("other.ifcx".into(), serde_json::to_vec(&release).unwrap());
            edit(&mut files, "openaec.ifcx", |d| {
                d["schemas"]["test::size"] = json!({"value": {"dataType": "Real"}});
                d["schemas"]["ifccad::extra"] = json!({"value": {"dataType": "Real"}});
            });
            edit(&mut files, "b.ifcx", |d| {
                let imports = d["imports"].as_array_mut().unwrap();
                imports.insert(if other_first { 0 } else { imports.len() }, json!({"uri": uri}));
            });
            let load = |size: Value, extra: Value, only: Value| {
                let mut files = files.clone();
                edit(&mut files, "b.ifcx", |d| {
                    let attributes = &mut d["data"][0]["attributes"];
                    attributes["test::size"] = size;
                    attributes["ifccad::extra"] = extra;
                    attributes["test::other"] = only;
                });
                load_files(seal(files))
            };
            let (good, bad) = if newest == other { (json!("1"), json!(1.5)) } else { (json!(1.5), json!("1")) };
            let p = load(good.clone(), good.clone(), json!(1)).unwrap();
            let mut versions = ["2026.52.1", other];
            versions.sort();
            assert_eq!(differences(&p), [format!(
                "OpenAEC schema {}, {} differ; {newest} is used for ifccad::extra, test::size", versions[0], versions[1]
            )]);
            // A value the newest one does not allow, and a name only the other one holds.
            for (size, extra, only, name) in [
                (&bad, &good, json!(1), "test::size"),
                (&good, &bad, json!(1), "ifccad::extra"),
                (&good, &good, json!("1"), "test::other"),
            ] {
                let e = load(size.clone(), extra.clone(), only).unwrap_err();
                assert_eq!((e.code.as_str(), e.message.contains(name)), ("SCHEMA_VALUE", true), "{}", e.message);
            }
        }
    }
}
#[test]
fn releases_that_agree_on_what_they_share_say_nothing() {
    let uri = RELEASE.replace("2026.52.1", "2026.53.0");
    let mut release = doc(&uri, &[], json!([]));
    release["schemas"] = json!({"test::target": {"value": {"dataType": "Reference"}}, "test::new": {"value": {"dataType": "Real"}}});
    let mut files = with_release(json!({"dataType": "Integer"}), true);
    files.insert("newer.ifcx".into(), serde_json::to_vec(&release).unwrap());
    edit(&mut files, "b.ifcx", |d| d["imports"].as_array_mut().unwrap().push(json!({"uri": uri})));
    assert!(differences(&load_files(seal(files)).unwrap()).is_empty());
}
#[test]
fn a_package_with_an_older_release_next_to_an_import_of_the_bundled_one() {
    let old = RELEASE.replace("2026.52.1", "2026.9.0");
    let mut release = doc(&old, &[], json!([]));
    release["schemas"] = json!({
        "openaec::planning::activity": {"value": {"dataType": "Integer"}},
        "openaec::planning::gone": {"value": {"dataType": "Integer"}}
    });
    for old_first in [true, false] {
        let with = |activity: Value, gone: Value| {
            let imports = if old_first { ["urn:test:old", "urn:test:new"] } else { ["urn:test:new", "urn:test:old"] };
            let documents = [
                ("project.ifcx", doc("urn:test:root", &imports, json!([]))),
                ("openaec.ifcx", release.clone()),
                ("old.ifcx", doc("urn:test:old", &[&old], json!([{"path": "/old", "attributes": {"openaec::planning::gone": gone}}]))),
                ("new.ifcx", doc("urn:test:new", &[RELEASE], json!([{"path": "/new", "attributes": {"openaec::planning::activity": activity}}]))),
            ];
            load_files(seal(documents.into_iter().map(|(name, d)| (name.to_owned(), serde_json::to_vec(&d).unwrap())).collect()))
        };
        let activity = json!({"name": "Pour", "predefinedType": "CONSTRUCTION", "start": "2027-01-04T08:00:00"});
        let p = with(activity.clone(), json!(1)).unwrap();
        assert_eq!(p.schema_versions, ["2026.52.1", "2026.9.0"]);
        assert_eq!(p.warnings.len(), 1);
        assert_eq!(differences(&p), ["OpenAEC schema 2026.52.1, 2026.9.0 differ; 2026.52.1 is used for openaec::planning::activity"]);
        assert_eq!(with(json!(1), json!(1)).unwrap_err().code, "SCHEMA_VALUE");
        assert_eq!(with(activity.clone(), json!("1")).unwrap_err().code, "SCHEMA_VALUE");
    }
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
/// A studio file that imports `version` of the shared schema and carries nothing else.
fn importing(version: &str, data: Value) -> Files {
    let uri = RELEASE.replace("2026.52.1", version);
    let root = doc("urn:test:root", &[&uri], data);
    seal([("project.ifcx".to_owned(), serde_json::to_vec(&root).unwrap())].into_iter().collect())
}
#[test]
fn a_release_that_is_not_at_hand_is_replaced_by_the_newest_one_that_is() {
    let task = |start: Value| json!([
        {"path": "/task", "attributes": {
            "openaec::planning::activity": {
                "name": "Pour", "predefinedType": "CONSTRUCTION", "start": start, "constraint": {"kind": "new"}
            },
            "openaec::planning::later": {"unknown": true}, "openaec::planning::other": 1
        }}
    ]);
    let schema_warnings = |p: &ifcx_project::LoadedProject| -> Vec<String> {
        p.warnings.iter().map(|w| format!("{}: {}", w.code, w.message)).collect()
    };
    // Newer, older, and a version number that is only greater when compared as a number.
    for version in ["2026.52.2", "2026.9.0", "2026.100.0"] {
        let p = load_files(importing(version, task(json!("2027-01-04T08:00:00")))).unwrap();
        assert_eq!(p.schema_versions, [version]);
        assert_eq!(p.documents, ["urn:test:root"]);
        let warnings = schema_warnings(&p);
        assert_eq!(warnings.len(), 1, "{warnings:?}");
        assert!(warnings[0].starts_with("SCHEMA_RELEASE_MISSING: "));
        assert!(warnings[0].contains(version) && warnings[0].contains("2026.52.1"));
        assert_eq!(p.nodes["/task"].attributes["openaec::planning::activity"]["constraint"]["kind"], "new");
        // What the older release does know is still checked.
        let e = load_files(importing(version, task(json!(8)))).unwrap_err();
        assert_eq!(e.code, "SCHEMA_VALUE");
    }
    // The bundled release is that release, so there is nothing to say about it.
    let exact = load_files(importing("2026.52.1", json!([{"path": "/a"}]))).unwrap();
    assert!(exact.warnings.is_empty());
    let exact = load_files(importing("2026.52.1", task(json!("2027-01-04")))).unwrap();
    assert!(exact.warnings.iter().all(|w| w.code == "UNKNOWN_ATTRIBUTE") && exact.warnings.len() == 2);

    // Any other import still has to be in the package.
    let mut files = importing("2026.52.2", json!([]));
    edit(&mut files, "project.ifcx", |d| d["imports"].as_array_mut().unwrap().push(json!({"uri": "urn:test:gone"})));
    let e = load_files(seal(files)).unwrap_err();
    assert_eq!((e.code.as_str(), e.message.as_str()), ("MISSING_IMPORT", "urn:test:gone"));
}
#[test]
fn a_release_in_the_package_is_used_itself() {
    let uri = RELEASE.replace("2026.52.1", "2026.52.2");
    let mut release = doc(&uri, &[], json!([]));
    release["schemas"] = json!({"openaec::planning::later": {"value": {"dataType": "Real"}}});
    let with = |value: Value| {
        let mut files = importing("2026.52.2", json!([{"path": "/a", "attributes": {"openaec::planning::later": value}}]));
        files.insert("openaec.ifcx".into(), serde_json::to_vec(&release).unwrap());
        seal(files)
    };
    assert!(load_files(with(json!(1.5))).unwrap().warnings.is_empty());
    assert_eq!(load_files(with(json!("1.5"))).unwrap_err().code, "SCHEMA_VALUE");
}
#[test]
fn the_checksum_of_an_import_holds_for_the_bundled_release_too() {
    let pinned = |version: &str, digest: &str| {
        let mut files = importing(version, json!([{"path": "/a"}]));
        edit(&mut files, "project.ifcx", |d| d["imports"][0]["integrity"] = json!(format!("sha256:{digest}")));
        load_files(seal(files))
    };
    let bundled = format!("{:x}", Sha256::digest(include_bytes!("../../ifcx-reference/schemas/openaec.ifcx")));
    pinned("2026.52.1", &bundled).unwrap();
    assert_eq!(pinned("2026.52.1", "00").unwrap_err().code, "IMPORT_INTEGRITY_MISMATCH");
    assert_eq!(pinned("2026.52.2", "00").unwrap().warnings[0].code, "SCHEMA_RELEASE_MISSING");
}

/// One document, the way a studio writes it: `schemas`, then `data` with its key order kept.
fn single(schemas: &str, data: &str) -> Files {
    let text = format!(
        r#"{{"header":{{"id":"urn:test:root","ifcxVersion":"ifcx_alpha","dataVersion":"1","author":"test","timestamp":""}},"imports":[],"schemas":{schemas},"data":{data}}}"#
    );
    seal([("project.ifcx".to_owned(), text.into_bytes())].into_iter().collect())
}
#[test]
fn a_node_gets_what_its_bases_say_and_its_own_value_wins_as_a_whole() {
    let files = single("{}", r#"[
        {"path":"/part"},{"path":"/other"},
        {"path":"/base","attributes":{"base":1},"children":{"leaf":"/part"}},
        {"path":"/type","inherits":{"base":"/base"},"attributes":{"name":"type","size":{"width":1,"height":2}},"children":{"a":"/part","b":"/part","c":"/part"}},
        {"path":"/thing","inherits":{"type":"/type","off":null},"attributes":{"size":{"width":3}},"children":{"b":"/other","c":null}},
        {"path":"/plain","attributes":{"name":"plain"}}
    ]"#);
    let p = load_files(files.clone()).unwrap();
    let thing = &p.nodes["/thing"];
    assert_eq!(json!(thing.attributes), json!({"base": 1, "name": "type", "size": {"width": 3}}));
    assert_eq!(json!(thing.children), json!({"leaf": "/part", "a": "/part", "b": "/other", "c": null}));
    assert_eq!(json!(thing.inherits), json!({"type": "/type", "off": null}));
    assert_eq!(p.inherited["/thing"], ["base", "name"].map(String::from).into());
    assert!(!p.inherited.contains_key("/plain") && !p.inherited.contains_key("/base"));
    let children: Vec<_> = p.links.iter().filter(|l| l.source == "/thing")
        .map(|l| (l.relation.as_str(), l.target.as_str())).collect();
    assert_eq!(children, [("child:b", "/other"), ("child:a", "/part"), ("child:leaf", "/part")]);
    // One warning for each unknown attribute, on the node that states it.
    let unknown: Vec<_> = p.warnings.iter().filter(|w| w.code == "UNKNOWN_ATTRIBUTE").map(|w| w.node.as_deref().unwrap()).collect();
    assert_eq!(unknown, ["/base", "/plain", "/thing", "/type", "/type"]);
    // The files and what is said about them did not change.
    assert_eq!(p.files, files);
    assert_eq!(p.source_equivalence["urn:test:root"], true);
}
#[test]
fn a_later_base_wins_in_the_order_the_file_writes_them() {
    let data = |slots: &str| format!(r#"[
        {{"path":"/x"}},{{"path":"/y"}},
        {{"path":"/one","attributes":{{"v":1,"gone":1,"only":1}},"children":{{"c":"/x","kept":"/x"}}}},
        {{"path":"/two","attributes":{{"v":2,"gone":null}},"children":{{"c":"/y","kept":null}}}},
        {{"path":"/thing","inherits":{{{slots}}}}}
    ]"#);
    for (slots, v, gone, c) in [
        (r#""z":"/one","a":"/two""#, 2, Value::Null, "/y"),
        (r#""z":"/two","a":"/one""#, 1, json!(1), "/x"),
    ] {
        let p = load_files(single("{}", &data(slots))).unwrap();
        let thing = &p.nodes["/thing"];
        assert_eq!(json!(thing.attributes), json!({"v": v, "gone": gone, "only": 1}), "{slots}");
        assert_eq!(json!(thing.children), json!({"c": c, "kept": "/x"}), "{slots}");
    }
    // Another layer adds a base after the ones that are there, and null takes one away.
    let mut files = fixture();
    edit(&mut files, "a.ifcx", |d| d["data"] = json!([
        {"path": "/one", "attributes": {"v": 1}}, {"path": "/two", "attributes": {"v": 2}},
        {"path": "/added", "inherits": {"z": "/one"}}, {"path": "/removed", "inherits": {"a": "/one", "b": "/two"}}
    ]));
    edit(&mut files, "b.ifcx", |d| {
        d["header"]["openaecComposition"] = json!("overlay");
        d["data"] = json!([{"path": "/added", "inherits": {"a": "/two"}}, {"path": "/removed", "inherits": {"b": null}}, {"path": "/wall"}]);
    });
    let p = load_files(seal(files)).unwrap();
    assert_eq!(p.nodes["/added"].attributes["v"], 2);
    assert_eq!(p.nodes["/removed"].attributes["v"], 1);
}
#[test]
fn an_inherited_reference_holds_for_the_node_but_openaec_links_are_not_repeated() {
    let schemas = r#"{"material":{"value":{"dataType":"Reference"}},"openaec::links":{"value":{"dataType":"Array","arrayRestrictions":{"value":{"dataType":"Object","objectRestrictions":{"values":{"relation":{"dataType":"String"},"target":{"dataType":"Reference"}}}}}}}}"#;
    let data = |material: &str| format!(r#"[
        {{"path":"/oak"}},{{"path":"/wall"}},
        {{"path":"/type","attributes":{{"material":{material},"openaec::links":[{{"relation":"costs","target":"/wall"}}]}}}},
        {{"path":"/thing","inherits":{{"type":"/type"}}}}
    ]"#);
    let p = load_files(single(schemas, &data(r#""/oak""#))).unwrap();
    let links: Vec<_> = p.links.iter().map(|l| (l.source.as_str(), l.relation.as_str(), l.target.as_str())).collect();
    assert_eq!(links, [("/thing", "material", "/oak"), ("/type", "material", "/oak"), ("/type", "costs", "/wall")]);
    assert!(p.warnings.is_empty(), "{:?}", p.warnings);
    let e = load_files(single(schemas, &data("5"))).unwrap_err();
    assert_eq!((e.code.as_str(), e.message.as_str()), ("SCHEMA_VALUE", "/type: material: expected Reference"));
}
#[test]
fn an_inheritance_cycle_and_a_missing_base_name_the_node() {
    let e = load_files(single("{}", r#"[{"path":"/a","inherits":{"x":"/b"}},{"path":"/b","inherits":{"y":"/c"}},{"path":"/c","inherits":{"z":"/b"}}]"#)).unwrap_err();
    assert_eq!((e.code.as_str(), e.message.as_str()), ("INHERITANCE_CYCLE", "/c → /b (inherits:z)"));
    let e = load_files(single("{}", r#"[{"path":"/a","inherits":{"x":"/a"}}]"#)).unwrap_err();
    assert_eq!((e.code.as_str(), e.message.as_str()), ("INHERITANCE_CYCLE", "/a → /a (inherits:x)"));
    let e = load_files(single("{}", r#"[{"path":"/a","inherits":{"x":"/nowhere"}}]"#)).unwrap_err();
    assert_eq!((e.code.as_str(), e.message.as_str()), ("MISSING_REFERENCE", "/a → /nowhere (inherits:x)"));
}
#[test]
fn a_result_is_stale_by_what_the_files_say_and_not_by_what_a_node_inherits() {
    let type_ = r#"{"path":"/type","attributes":{"size":1}}"#;
    let thing = r#"{"path":"/thing","inherits":{"type":"/type"}}"#;
    let written = ifcx_project::node_fingerprint(&serde_json::from_str(thing).unwrap());
    for (fingerprint, stale) in [(written.as_str(), false), ("other", true)] {
        let p = load_files(single("{}", &format!(
            r#"[{type_},{thing},{{"path":"/result","attributes":{{"openaec::derivation":{{"inputs":[{{"target":"/thing","fingerprint":"{fingerprint}"}}]}}}}}}]"#
        ))).unwrap();
        assert_eq!(p.nodes["/thing"].attributes["size"], 1);
        assert_eq!(p.warnings.iter().any(|w| w.code == "STALE_DERIVATION"), stale);
    }
}
