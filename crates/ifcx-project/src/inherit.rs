//! Composition of `inherits`, the way buildingSMART's IFC5-development does it: the
//! bases of a node in the order the file writes them, a later one over an earlier
//! one, and what the node says itself over all of them.
use crate::{Link, ProjectError, Result};
use ifcx_core::IfcxDataEntry;
use serde::{de, Deserialize};
use serde_json::Value;
use std::collections::{BTreeMap, BTreeSet, HashMap};

/// What the inherited copies of one package may take in memory together.
const MAX_INHERITED: usize = 512 * 1024 * 1024;

type Nodes = BTreeMap<String, IfcxDataEntry>;
/// Per inheriting node: slot name and path of each base, weakest first.
type Bases = BTreeMap<String, Vec<(String, String)>>;

/// Give every node with active `inherits` the attributes and children of its bases.
/// Returns per node the names of the attributes it got that way.
pub(crate) fn compose<'a>(
    nodes: &mut Nodes,
    links: &mut Vec<Link>,
    documents: impl Iterator<Item = &'a [u8]>,
    references: impl Fn(&str, &Value) -> Result<Vec<String>>,
) -> Result<BTreeMap<String, BTreeSet<String>>> {
    compose_within(MAX_INHERITED, nodes, links, documents, references)
}

fn compose_within<'a>(
    mut budget: usize,
    nodes: &mut Nodes,
    links: &mut Vec<Link>,
    documents: impl Iterator<Item = &'a [u8]>,
    references: impl Fn(&str, &Value) -> Result<Vec<String>>,
) -> Result<BTreeMap<String, BTreeSet<String>>> {
    let mut inherited = BTreeMap::new();
    let bases = bases(nodes, documents)?;
    for path in bases_first(&bases)? {
        let mut node = nodes.remove(path).expect("inheriting node exists");
        let mut names = BTreeSet::new();
        // Strongest base first, so nothing is copied that is overruled anyway.
        for (_, target) in bases[path].iter().rev() {
            let base = &nodes[target];
            for (key, value) in &base.attributes {
                if node.attributes.contains_key(key) {
                    continue;
                }
                budget = budget.checked_sub(weight(value)).ok_or_else(|| {
                    ProjectError::new("PACKAGE_LIMIT", format!("{path}: inherited data is too large"))
                })?;
                // The base itself already states its openaec::links. Repeating them here
                // would count one quantity, cost or activity several times.
                if key != "openaec::links" {
                    links.extend(references(key, value)?.into_iter().map(|target| Link {
                        source: path.clone(),
                        target,
                        relation: key.clone(),
                    }));
                }
                names.insert(key.clone());
                node.attributes.insert(key.clone(), value.clone());
            }
            for (slot, target) in &base.children {
                // Null removes a child from the base, not from the base before it.
                let Some(target) = target else { continue };
                if node.children.contains_key(slot) {
                    continue;
                }
                links.push(Link {
                    source: path.clone(),
                    target: target.clone(),
                    relation: format!("child:{slot}"),
                });
                node.children.insert(slot.clone(), Some(target.clone()));
            }
        }
        nodes.insert(path.clone(), node);
        inherited.insert(path.clone(), names);
    }
    Ok(inherited)
}

fn bases<'a>(nodes: &Nodes, documents: impl Iterator<Item = &'a [u8]>) -> Result<Bases> {
    let mut bases = Bases::new();
    let mut several = false;
    for node in nodes.values() {
        let mut slots: Vec<_> = node
            .inherits
            .iter()
            .filter_map(|(slot, target)| Some((slot.clone(), target.clone()?)))
            .collect();
        slots.sort();
        for (slot, target) in &slots {
            if !nodes.contains_key(target) {
                return Err(ProjectError::new(
                    "MISSING_REFERENCE",
                    format!("{} → {target} (inherits:{slot})", node.path),
                ));
            }
        }
        several |= slots.len() > 1;
        if !slots.is_empty() {
            bases.insert(node.path.clone(), slots);
        }
    }
    if several {
        // The parsed nodes hold their slots unordered, so read the order from the files.
        let mut written = HashMap::<String, Vec<String>>::new();
        for bytes in documents {
            let document: Written = serde_json::from_slice(bytes)
                .map_err(|e| ProjectError::new("INVALID_JSON", e.to_string()))?;
            for node in document.data {
                if bases.get(&node.path).is_none_or(|slots| slots.len() < 2) {
                    continue;
                }
                let order = written.entry(node.path).or_default();
                for (slot, active) in node.inherits.0 {
                    if !active {
                        order.retain(|name| *name != slot);
                    } else if !order.contains(&slot) {
                        order.push(slot);
                    }
                }
            }
        }
        for (path, order) in written {
            let slots = bases.get_mut(&path).expect("node has several bases");
            slots.sort_by_key(|(slot, _)| order.iter().position(|name| name == slot));
        }
    }
    Ok(bases)
}

/// Every base before the nodes that inherit from it. No recursion: a chain may be long.
fn bases_first(bases: &Bases) -> Result<Vec<&String>> {
    let mut order = Vec::new();
    let mut done = BTreeSet::new();
    for start in bases.keys() {
        if done.contains(start) {
            continue;
        }
        let mut active = BTreeSet::from([start]);
        let mut stack = vec![(start, bases[start].iter())];
        while let Some((path, rest)) = stack.last_mut() {
            let path = *path;
            let Some((slot, target)) = rest.next() else {
                active.remove(path);
                done.insert(path);
                order.push(path);
                stack.pop();
                continue;
            };
            if active.contains(target) {
                return Err(ProjectError::new(
                    "INHERITANCE_CYCLE",
                    format!("{path} → {target} (inherits:{slot})"),
                ));
            }
            if done.contains(target) {
                continue;
            }
            if let Some((target, next)) = bases.get_key_value(target) {
                active.insert(target);
                stack.push((target, next.iter()));
            }
        }
    }
    Ok(order)
}

/// About the memory a copy takes.
fn weight(value: &Value) -> usize {
    std::mem::size_of::<Value>()
        + match value {
            Value::String(text) => text.len(),
            Value::Array(items) => items.iter().map(weight).sum(),
            Value::Object(fields) => fields.iter().map(|(k, v)| k.len() + weight(v)).sum(),
            _ => 0,
        }
}

#[derive(Deserialize)]
struct Written {
    #[serde(default)]
    data: Vec<WrittenNode>,
}
#[derive(Deserialize)]
struct WrittenNode {
    path: String,
    #[serde(default)]
    inherits: Slots,
}
/// Slot names as the file orders them, and whether each one names a base.
#[derive(Default)]
struct Slots(Vec<(String, bool)>);
impl<'de> Deserialize<'de> for Slots {
    fn deserialize<D: de::Deserializer<'de>>(deserializer: D) -> std::result::Result<Self, D::Error> {
        struct Visitor;
        impl<'de> de::Visitor<'de> for Visitor {
            type Value = Slots;
            fn expecting(&self, f: &mut std::fmt::Formatter) -> std::fmt::Result {
                f.write_str("an object of paths")
            }
            fn visit_map<A: de::MapAccess<'de>>(self, mut map: A) -> std::result::Result<Slots, A::Error> {
                let mut slots = Vec::new();
                while let Some((slot, target)) = map.next_entry::<String, Option<String>>()? {
                    slots.push((slot, target.is_some()));
                }
                Ok(Slots(slots))
            }
        }
        deserializer.deserialize_map(Visitor)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    fn nodes(data: Value) -> Nodes {
        let data: Vec<IfcxDataEntry> = serde_json::from_value(data).unwrap();
        data.into_iter().map(|n| (n.path.clone(), n)).collect()
    }
    #[test]
    fn copies_stay_within_the_budget() {
        let mut data = vec![json!({"path": "/type", "attributes": {"mesh": vec![0.5; 1000]}})];
        data.extend((0..10).map(|i| json!({"path": format!("/{i}"), "inherits": {"type": "/type"}})));
        let one = 1001 * std::mem::size_of::<Value>();
        for (budget, fits) in [(one * 10, true), (one * 10 - 1, false)] {
            let mut nodes = nodes(json!(data));
            let result =
                compose_within(budget, &mut nodes, &mut vec![], std::iter::empty(), |_, _| Ok(vec![]));
            assert_eq!(result.is_ok(), fits);
            if let Err(e) = result {
                assert_eq!((e.code.as_str(), e.message.as_str()), ("PACKAGE_LIMIT", "/9: inherited data is too large"));
            }
        }
    }
    #[test]
    fn a_very_long_chain_needs_no_recursion() {
        let last = 200_000;
        let mut data = vec![json!({"path": "0", "attributes": {"name": "first"}})];
        data.extend((1..=last).map(|i| json!({"path": i.to_string(), "inherits": {"base": (i - 1).to_string()}})));
        let mut nodes = nodes(json!(data));
        compose(&mut nodes, &mut vec![], std::iter::empty(), |_, _| Ok(vec![])).unwrap();
        assert_eq!(nodes[&last.to_string()].attributes["name"], "first");
    }
}
