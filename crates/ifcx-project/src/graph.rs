use crate::{Diagnostic, Files, Link, LoadedProject, Manifest, ProjectError, Result};
use ifcx_core::{IfcxDataEntry, IfcxDocument};
use serde_json::Value;
use std::collections::{BTreeMap, BTreeSet, HashMap};
fn error(code: &str, msg: impl Into<String>) -> ProjectError {
    ProjectError::new(code, msg)
}
fn visit(
    id: &str,
    docs: &BTreeMap<String, IfcxDocument>,
    active: &mut BTreeSet<String>,
    seen: &mut BTreeSet<String>,
    order: &mut Vec<String>,
) -> Result<()> {
    if seen.contains(id) {
        return Ok(());
    }
    if active.len() > 128 {
        return Err(error("IMPORT_DEPTH", "Import nesting exceeds 128"));
    }
    if !active.insert(id.into()) {
        return Err(error("IMPORT_CYCLE", id));
    }
    let doc = docs.get(id).ok_or_else(|| error("MISSING_IMPORT", id))?;
    for import in &doc.imports {
        visit(&import.uri, docs, active, seen, order)?;
    }
    active.remove(id);
    seen.insert(id.into());
    order.push(id.into());
    Ok(())
}
/// Version of the shared OpenAEC schema when this is the address of one of its releases.
fn release_version(uri: &str) -> Option<&str> {
    uri.strip_prefix("https://github.com/OpenAEC-Foundation/ifcx-schema/releases/download/v")?
        .strip_suffix("/openaec.ifcx")
}
fn merge<T: Clone + PartialEq>(
    target: &mut HashMap<String, T>,
    incoming: &HashMap<String, T>,
    overlay: bool,
    location: &str,
) -> Result<()> {
    for (k, v) in incoming {
        if !overlay && target.get(k).is_some_and(|previous| previous != v) {
            return Err(error(
                "OWNERSHIP_CONFLICT",
                format!("{location}: {k}; declare an explicit overlay"),
            ));
        }
        target.insert(k.clone(), v.clone());
    }
    Ok(())
}

pub(crate) fn load(
    manifest: Manifest,
    mut docs: BTreeMap<String, IfcxDocument>,
    files: Files,
) -> Result<LoadedProject> {
    let mut order = Vec::new();
    visit(
        &manifest.entrypoint,
        &docs,
        &mut BTreeSet::new(),
        &mut BTreeSet::new(),
        &mut order,
    )?;
    let mut nodes: BTreeMap<String, IfcxDataEntry> = BTreeMap::new();
    // Uniquely owned nodes move unchanged. Only colliding paths need original
    // fingerprints to prove whether a standalone source survives composition.
    let mut first_owner = BTreeMap::<String, String>::new();
    let mut collisions = BTreeMap::<String, Vec<(String, String)>>::new();
    let mut source_equivalence: BTreeMap<String, bool> =
        order.iter().map(|id| (id.clone(), true)).collect();
    let mut schemas: BTreeMap<String, Value> = BTreeMap::new();
    let mut released_ifccad: BTreeMap<String, Value> = BTreeMap::new();
    let mut versions = BTreeSet::new();
    let mut warnings = Vec::new();
    for id in &order {
        let doc = docs.get_mut(id).expect("visited document exists");
        let overlay = doc
            .header
            .additional
            .get("openaecComposition")
            .and_then(Value::as_str)
            == Some("overlay");
        let imported: BTreeSet<&str> = doc
            .imports
            .iter()
            .filter_map(|import| release_version(&import.uri))
            .collect();
        let declared = doc
            .header
            .additional
            .get("openaecSchema")
            .and_then(Value::as_str);
        if let Some(version) = declared.filter(|v| !imported.is_empty() && !imported.contains(v)) {
            warnings.push(Diagnostic {
                code: "SCHEMA_VERSION_MISMATCH".into(),
                message: format!(
                    "{id}: header names OpenAEC schema {version}; the imported {} is used",
                    imported.iter().copied().collect::<Vec<_>>().join(", ")
                ),
                node: None,
            });
        }
        if imported.is_empty() {
            versions.extend(declared.map(str::to_owned));
        } else {
            versions.extend(imported.into_iter().map(str::to_owned));
        }
        for (k, v) in &doc.schemas {
            // Kept apart, so a release never clashes with the profile a package brings
            // itself, while two releases or two such profiles that differ still do.
            let definitions = if release_version(id).is_some() && k.starts_with("ifccad::") {
                &mut released_ifccad
            } else {
                &mut schemas
            };
            if definitions.get(k).is_some_and(|prior| prior != v) {
                return Err(error("SCHEMA_CONFLICT", k));
            }
            definitions.insert(k.clone(), v.clone());
        }
        // Documents have been traversed; move owned nodes instead of duplicating
        // every CAD/mesh array in the browser heap. Original bytes stay in files.
        for node in std::mem::take(&mut doc.data) {
            if node.path.trim().is_empty() {
                return Err(error("EMPTY_NODE_PATH", id));
            }
            if let Some(prior) = nodes.get_mut(&node.path) {
                let originals = collisions.entry(node.path.clone()).or_insert_with(|| {
                    vec![(first_owner[&node.path].clone(), crate::node_fingerprint(prior))]
                });
                originals.push((id.clone(), crate::node_fingerprint(&node)));
                merge(&mut prior.attributes, &node.attributes, overlay, &node.path)?;
                merge(&mut prior.children, &node.children, overlay, &node.path)?;
                merge(&mut prior.inherits, &node.inherits, overlay, &node.path)?;
                merge(&mut prior.additional, &node.additional, overlay, &node.path)?;
            } else {
                first_owner.insert(node.path.clone(), id.clone());
                nodes.insert(node.path.clone(), node);
            }
        }
    }
    // The release also describes a newer IFCCAD profile than the one our drawings are
    // pinned to. The profile a package brings itself decides.
    for (k, v) in released_ifccad {
        schemas.entry(k).or_insert(v);
    }
    for (path, originals) in collisions {
        let final_fingerprint = crate::node_fingerprint(&nodes[&path]);
        for (owner, original) in originals {
            if original != final_fingerprint {
                source_equivalence.insert(owner, false);
            }
        }
    }
    let mut links = Vec::new();
    for node in nodes.values() {
        for (slot, target) in &node.children {
            if let Some(target) = target {
                links.push(Link {
                    source: node.path.clone(),
                    target: target.clone(),
                    relation: format!("child:{slot}"),
                });
            }
        }
        for (key, value) in &node.attributes {
            if let Some(schema) = schemas.get(key) {
                if value.is_null() {
                    warnings.push(Diagnostic {
                        code: "NULL_ATTRIBUTE".into(),
                        message: format!("{key}: retained null; no deletion semantics assumed"),
                        node: Some(node.path.clone()),
                    });
                    continue;
                }
                let mut targets = Vec::new();
                validate(
                    schema.get("value").unwrap_or(schema),
                    value,
                    &format!("{}: {key}", node.path),
                    &mut targets,
                )?;
                if key == "openaec::links" {
                    for link in value
                        .as_array()
                        .ok_or_else(|| error("SCHEMA_VALUE", "openaec::links must be an array"))?
                    {
                        links.push(Link {
                            source: node.path.clone(),
                            target: link["target"]
                                .as_str()
                                .ok_or_else(|| error("SCHEMA_VALUE", "link target required"))?
                                .into(),
                            relation: link["relation"]
                                .as_str()
                                .ok_or_else(|| error("SCHEMA_VALUE", "link relation required"))?
                                .into(),
                        });
                    }
                } else {
                    for target in targets {
                        links.push(Link {
                            source: node.path.clone(),
                            target,
                            relation: key.clone(),
                        });
                    }
                }
            } else {
                warnings.push(Diagnostic {
                    code: "UNKNOWN_ATTRIBUTE".into(),
                    message: format!("{key}: preserved without semantic validation"),
                    node: Some(node.path.clone()),
                });
            }
        }
    }
    for link in &links {
        if !nodes.contains_key(&link.target) {
            return Err(error(
                "MISSING_REFERENCE",
                format!("{} → {} ({})", link.source, link.target, link.relation),
            ));
        }
    }
    // Recorded results remain recorded; invalidation never invents a recalculation.
    let mut stale = BTreeSet::new();
    loop {
        let previous = stale.len();
        for node in nodes.values() {
            if let Some(inputs) = node
                .attributes
                .get("openaec::derivation")
                .and_then(|v| v["inputs"].as_array())
            {
                if inputs.iter().any(|input| {
                    let Some(target) = input["target"].as_str() else {
                        return true;
                    };
                    stale.contains(target)
                        || nodes.get(target).is_none_or(|source| {
                            input["fingerprint"].as_str()
                                != Some(crate::node_fingerprint(source).as_str())
                        })
                }) {
                    stale.insert(node.path.clone());
                }
            }
        }
        if stale.len() == previous {
            break;
        }
    }
    for path in stale {
        warnings.push(Diagnostic {
            code: "STALE_DERIVATION".into(),
            message: "An input changed or is stale; recorded output needs review/recalculation"
                .into(),
            node: Some(path),
        });
    }
    // Last, because fingerprints, equivalence and stale results are about what the files
    // say. Inherited values were checked above, on the node that states them.
    let inherited = crate::inherit::compose(
        &mut nodes,
        &mut links,
        order.iter().map(|id| {
            let file = manifest.files.iter().find(|file| &file.id == id);
            files[&file.expect("listed document").path].as_slice()
        }),
        |key, value| {
            let mut targets = Vec::new();
            if let Some(schema) = schemas.get(key).filter(|_| !value.is_null()) {
                validate(schema.get("value").unwrap_or(schema), value, key, &mut targets)?;
            }
            Ok(targets)
        },
    )?;
    links.sort();
    links.dedup();
    for id in docs.keys().filter(|id| !order.contains(id)) {
        warnings.push(Diagnostic {
            code: "UNUSED_DOCUMENT".into(),
            message: format!("Manifest document {id} is not imported by the entrypoint"),
            node: None,
        });
    }
    // HashMap attribute iteration must not change user-visible diagnostic order.
    warnings.sort_by(|a, b| (&a.node, &a.code, &a.message).cmp(&(&b.node, &b.code, &b.message)));
    Ok(LoadedProject {
        manifest,
        documents: order,
        schema_versions: versions.into_iter().collect(),
        nodes,
        links,
        warnings,
        files,
        source_equivalence,
        inherited,
    })
}

fn validate(schema: &Value, value: &Value, where_: &str, refs: &mut Vec<String>) -> Result<()> {
    let kind = schema["dataType"]
        .as_str()
        .ok_or_else(|| error("UNSUPPORTED_SCHEMA", format!("{where_}: dataType missing")))?;
    let mismatch = || error("SCHEMA_VALUE", format!("{where_}: expected {kind}"));
    match kind {
        "Reference" => refs.push(
            value
                .as_str()
                .filter(|s| !s.is_empty())
                .ok_or_else(mismatch)?
                .into(),
        ),
        "String" | "DateTime" | "Blob" => {
            if !value.is_string() {
                return Err(mismatch());
            }
        }
        "Boolean" => {
            if !value.is_boolean() {
                return Err(mismatch());
            }
        }
        "Real" => {
            if !value.is_number() {
                return Err(mismatch());
            }
        }
        "Integer" => {
            if !(value.is_i64() || value.is_u64()) {
                return Err(mismatch());
            }
        }
        "Enum" => {
            if !schema["enumRestrictions"]["options"]
                .as_array()
                .is_some_and(|options| options.contains(value))
            {
                return Err(mismatch());
            }
        }
        "Array" => {
            let values = value.as_array().ok_or_else(mismatch)?;
            let restrictions = &schema["arrayRestrictions"];
            if restrictions["min"]
                .as_u64()
                .is_some_and(|n| values.len() < (n as usize))
                || restrictions["max"]
                    .as_u64()
                    .is_some_and(|n| values.len() > (n as usize))
            {
                return Err(mismatch());
            }
            if let Some(element) = restrictions.get("value") {
                for (i, v) in values.iter().enumerate() {
                    validate(element, v, &format!("{where_}[{i}]"), refs)?;
                }
            }
        }
        "Object" => {
            let object = value.as_object().ok_or_else(mismatch)?;
            if let Some(fields) = schema["objectRestrictions"]["values"].as_object() {
                // The pinned IFCCAD codec accepts the closed Foreground colour
                // variant, while its published 0.1 schema still describes only
                // concrete RGB colours. Keep the upstream bytes untouched and
                // bridge precisely this native variant, including nested colours.
                if where_.contains("ifccad::")
                    && fields.len() == 3
                    && fields.contains_key("indexedColor")
                    && fields.contains_key("namedColor")
                    && fields["rgb"]["arrayRestrictions"]["min"] == 3
                    && fields["rgb"]["arrayRestrictions"]["max"] == 3
                    && object.contains_key("kind")
                {
                    return if object.len() == 1 && object["kind"] == "Foreground" {
                        Ok(())
                    } else {
                        Err(mismatch())
                    };
                }
                for (field, desc) in fields {
                    if let Some(v) = object.get(field) {
                        validate(desc, v, &format!("{where_}.{field}"), refs)?;
                    } else if desc["optional"] != true {
                        return Err(error("SCHEMA_VALUE", format!("{where_}: missing {field}")));
                    }
                }
            }
        }
        _ => return Err(error("UNSUPPORTED_SCHEMA", format!("{where_}: {kind}"))),
    }
    Ok(())
}

#[cfg(test)]
mod native_color_tests {
    use super::*;
    #[test]
    fn pinned_ifccad_foreground_variant_is_valid_but_not_an_arbitrary_schema_bypass() {
        let profile: Value = serde_json::from_str(include_str!(
            "../../ifcx-reference/schemas/ifccad-profile-0.1.0.ifcx"
        ))
        .unwrap();
        let color = &profile["schemas"]["ifccad::entity"]["value"]["objectRestrictions"]["values"]
            ["appearance"]["objectRestrictions"]["values"]["color"]["objectRestrictions"]["values"]
            ["value"];
        assert!(validate(
            color,
            &serde_json::json!({"kind":"Foreground"}),
            "ifccad::entity.appearance.color.value",
            &mut vec![]
        )
        .is_ok());
        for bad in [
            serde_json::json!({"kind":"Other"}),
            serde_json::json!({"kind":"Foreground","rgb":[1,2,3]}),
            serde_json::json!({"rgb":[-1,"x",3]}),
        ] {
            assert!(validate(
                color,
                &bad,
                "ifccad::entity.appearance.color.value",
                &mut vec![]
            )
            .is_err());
        }
    }
}
