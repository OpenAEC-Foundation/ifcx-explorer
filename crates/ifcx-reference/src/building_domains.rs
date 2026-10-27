use super::*;
use std::collections::BTreeSet;

/// Triangle/plane intersections; omit coplanar faces without a unique section.
fn section(mesh: &Value, axis: usize, value: f64) -> Vec<([f64; 2], [f64; 2])> {
    let points = mesh["points"].as_array().unwrap();
    let indices = mesh["faceVertexIndices"].as_array().unwrap();
    let axes = match axis {
        0 => [1, 2],
        1 => [0, 2],
        _ => [0, 1],
    };
    let mut result = vec![];
    let mut seen = BTreeSet::new();
    for face in indices.chunks_exact(3) {
        let p: Vec<[f64; 3]> = face
            .iter()
            .map(|i| {
                let p = &points[i.as_u64().unwrap() as usize];
                [
                    p[0].as_f64().unwrap(),
                    p[1].as_f64().unwrap(),
                    p[2].as_f64().unwrap(),
                ]
            })
            .collect();
        if p.iter().all(|p| (p[axis] - value).abs() < 1e-8) {
            continue;
        }
        let mut hits: Vec<[f64; 3]> = vec![];
        for i in 0..3 {
            let a = p[i];
            let b = p[(i + 1) % 3];
            let da = a[axis] - value;
            let db = b[axis] - value;
            let hit = if da.abs() < 1e-8 {
                Some(a)
            } else if da * db < 0.0 {
                let t = da / (da - db);
                Some(std::array::from_fn(|j| a[j] + t * (b[j] - a[j])))
            } else {
                None
            };
            if let Some(h) = hit {
                if !hits
                    .iter()
                    .any(|p| p.iter().zip(h).all(|(a, b)| (a - b).abs() < 1e-8))
                {
                    hits.push(h);
                }
            }
        }
        if hits.len() == 2 {
            let a = [hits[0][axes[0]], hits[0][axes[1]]];
            let b = [hits[1][axes[0]], hits[1][axes[1]]];
            let key = |p: [f64; 2]| [(p[0] * 1e6).round() as i64, (p[1] * 1e6).round() as i64];
            let mut pair = [key(a), key(b)];
            pair.sort();
            if pair[0] != pair[1] && seen.insert(pair) {
                result.push((a, b));
            }
        }
    }
    result
}
/// Preserve every cut edge once in connected IFCCAD polylines. Junctions end
/// paths rather than implying an arbitrary continuation. Endpoint snap is 1 µm.
fn chains(segments: Vec<([f64; 2], [f64; 2])>) -> Vec<Vec<[f64; 2]>> {
    type Key = [i64; 2];
    let key = |p: [f64; 2]| [(p[0] * 1e6).round() as i64, (p[1] * 1e6).round() as i64];
    let edges: Vec<[Key; 2]> = segments
        .into_iter()
        .map(|(a, b)| [key(a), key(b)])
        .filter(|e| e[0] != e[1])
        .collect();
    let mut adjacent: BTreeMap<Key, Vec<usize>> = BTreeMap::new();
    for (i, [a, b]) in edges.iter().enumerate() {
        adjacent.entry(*a).or_default().push(i);
        adjacent.entry(*b).or_default().push(i);
    }
    let mut used = vec![false; edges.len()];
    let mut paths = vec![];
    let starts: Vec<(Key, usize)> = adjacent
        .iter()
        .filter(|(_, v)| v.len() != 2)
        .flat_map(|(p, v)| v.iter().map(move |i| (*p, *i)))
        .chain(edges.iter().enumerate().map(|(i, e)| (e[0], i)))
        .collect();
    for (start, first) in starts {
        if used[first] {
            continue;
        }
        let mut at = start;
        let mut edge = first;
        let mut path = vec![start];
        loop {
            used[edge] = true;
            at = if edges[edge][0] == at {
                edges[edge][1]
            } else {
                edges[edge][0]
            };
            path.push(at);
            let next = &adjacent[&at];
            if at == start || next.len() != 2 {
                break;
            }
            let Some(i) = next.iter().find(|i| !used[**i]) else {
                break;
            };
            edge = *i;
        }
        paths.push(
            path.into_iter()
                .map(|p| [p[0] as f64 / 1e6, p[1] as f64 / 1e6])
                .collect(),
        );
    }
    paths
}
fn rate(category: &str, unit: &str) -> f64 {
    if unit == "st" {
        return if category == "Installaties" {
            185.0
        } else {
            95.0
        };
    }
    match category {
        "Fundering" => 450.0,
        "Wanden" => 320.0,
        "Draagconstructie" => 950.0,
        "Gevels en kozijnen" => 800.0,
        _ => 250.0,
    }
}

pub(super) fn add(
    files: &mut Files,
    seed: &Value,
    elements: &BTreeMap<String, Value>,
) -> Result<()> {
    let common = [SCHEMA, "urn:openaec:reference:schema"];
    let mut quantities = vec![];
    let mut costs = vec![];
    let mut formulas = vec![];
    let mut groups: BTreeMap<(String, String), Vec<String>> = BTreeMap::new();
    for e in seed["elements"].as_array().unwrap() {
        if e["role"] == "assembly" {
            continue;
        }
        let id = e["id"].as_str().unwrap();
        let suffix = id.rsplit('/').next().unwrap();
        let category = e["category"].as_str().unwrap();
        let use_volume = category != "Installaties"
            && e["ifcClass"] != "IfcDoor"
            && e["ifcClass"] != "IfcWindow";
        let volume = e["volumeM3"].as_f64().filter(|v| *v > 0.0);
        let (value, unit, method) = if let Some(v) = volume.filter(|_| use_volume) {
            (
                v,
                "m³",
                "Gesloten driehoeksmesh: georiënteerde tetraëders; bronopeningen verwerkt.",
            )
        } else {
            (
                1.0,
                "st",
                "Eén fysiek bladobject; geen gesloten volumemaat aangenomen.",
            )
        };
        let qpath = format!("/quantities/{suffix}");
        let q = node(
            &qpath,
            "Afgeleide hoeveelheid",
            json!({"openaec::quantity":{"value":value,"unit":unit,"formula":method,"status":"derived"},"openaec::derivation":super::super::derivation(&[&elements[id]],method)}),
            vec![link("quantifies", id)],
        );
        if e["phase"] != "existing" {
            let r = rate(category, unit);
            costs.push(node(&format!("/estimates/{suffix}"),&format!("Voorbeeldpost · {}",e["name"].as_str().unwrap()),json!({"openaec::estimate":{"quantity":qpath,"rate":r,"unit":format!("EUR/{unit}"),"currency":"EUR","total":(value*r*100.0).round()/100.0,"status":"example","assumption":"Fictief categorietarief; geen projectbegroting of normatieve meetstaat. Onbekende fasen illustratief als werkpakket opgenomen; bekende bestaande delen uitgesloten."},"openaec::derivation":super::super::derivation(&[&q],"Hoeveelheid × fictief categorietarief; fysieke bladen eenmaal.")}),vec![link("costs",id)]));
            groups
                .entry((e["storey"].as_str().unwrap().into(), category.into()))
                .or_default()
                .push(id.into());
        }
        if let Some(v) = volume.filter(|_| category == "Fundering" && e["ifcClass"] != "IfcPile") {
            formulas.push(node(&format!("/formulas/{suffix}"),"Illustratie eigengewicht",json!({"openaec::formula":{"expression":"G = V × γ","inputs":{"volumeM3":v,"assumedUnitWeightKnM3":25.0},"value":v*25.0,"unit":"kN","status":"example","assumption":"Aangenomen betongewicht 25 kN/m³; illustratief eigengewicht, geen materiaalbevestiging, krachtsverdeling of normtoets."},"openaec::derivation":super::super::derivation(&[&q],"Gesloten meshvolume × aangenomen 25 kN/m³.")}),vec![link("calculates",id)]));
        }
        quantities.push(q);
    }
    write(
        files,
        "quantities/elements.ifcx",
        "urn:openaec:school:quantities",
        &common,
        quantities,
    );
    write(
        files,
        "cost/estimates.ifcx",
        "urn:openaec:school:cost",
        &common,
        costs,
    );
    let mut planning = vec![];
    let mut previous = None;
    for (i, ((level, category), ids)) in groups.into_iter().enumerate() {
        let id = format!("/planning/work-{i}");
        let mut activity = json!({"start":format!("2027-{:02}-01",1+i/4),"endExclusive":format!("2027-{:02}-{:02}",1+i/4,8+(i%4)*5),"status":"example"});
        if i % 4 == 0 {
            if let Some(ref p) = previous {
                activity["predecessor"] = json!(p);
            }
        }
        planning.push(node(&id,&format!("{level} · {category}"),json!({"openaec::activity":activity,"openaec::provenance":provenance("example","/sources/building-ifc","Illustratieve werkpakketten per bronverdieping/categorie; geen bronplanning.")}),ids.iter().map(|s|link("schedules",s)).collect()));
        previous = Some(id);
    }
    write(
        files,
        "planning/work-packages.ifcx",
        "urn:openaec:school:planning",
        &common,
        planning,
    );
    let legacy = super::super::reference_files()?;
    let mut analysis: Value = serde_json::from_slice(&legacy["analyse/raamwerk.ifcx"]).unwrap();
    let mut checks: Value = serde_json::from_slice(&legacy["berekeningen/controles.ifcx"]).unwrap();
    let column = "/elements/8bd65203674658a49f54d1cef9646bc5";
    let beam = "/elements/4d9cbbb99b1f585fa2a14c81de60b283";
    let short = "/elements/9d6bf4b200f85a0a834ed2fd53805d0e";
    let note="Bronraamwerk is een 2D-idealisatie. Koppeling op profiel en locatie; lengten en richtingen verschillen van IFC. Geen bewezen 2D/3D-registratie of geldige normtoets van het gebouwmodel.";
    for n in analysis["data"].as_array_mut().unwrap() {
        if let Some(m) = n["attributes"].get("openaec::analysisMember") {
            let target = if m["profile"] == "Ø76×4" {
                column
            } else if n["path"] == "/analysis/m3" {
                short
            } else {
                beam
            };
            n["attributes"]["openaec::links"] = json!([link("analyses", target)]);
            n["attributes"]["openaec::assessment"] =
                json!({"status":"requires-review","note":note});
        }
    }
    for n in checks["data"].as_array_mut().unwrap() {
        if n["attributes"].get("openaec::calculation").is_some() {
            n["attributes"]
                .as_object_mut()
                .unwrap()
                .remove("openaec::derivation");
            let target = if n["path"] == "/calculations/column" {
                column
            } else {
                beam
            };
            n["attributes"]["openaec::links"] = json!([link("sourceCheck", target)]);
            n["attributes"]["openaec::assessment"] =
                json!({"status":"requires-review","note":note});
        }
    }
    let mut data = analysis["data"].as_array().unwrap().clone();
    data.push(node(
        "/analysis/context",
        "Entree · bronraamwerk",
        json!({"openaec::analysisContext":{"note":note,"status":"requires-review"}}),
        vec![],
    ));
    write(
        files,
        "analysis/entrance.ifcx",
        "urn:openaec:school:analysis",
        &common,
        data,
    );
    formulas.extend(checks["data"].as_array().unwrap().iter().cloned());
    write(
        files,
        "calculations/illustrations.ifcx",
        "urn:openaec:school:calculations",
        &common,
        formulas,
    );
    let cad_imports = [
        SCHEMA,
        "urn:openaec:reference:schema",
        "urn:example:ifccad:0.1.0",
    ];
    for (number, (key, name, axis, value)) in [
        ("ground", "Begane grond", 2, 1.2),
        ("first", "Eerste verdieping", 2, 4.52),
        ("roof", "Dakniveau", 2, 7.1),
        ("upper-roof", "Bovenste dakniveau", 2, 8.76),
        ("section-x", "Doorsnede X", 0, 15.0),
        ("section-y", "Doorsnede Y", 1, -30.0),
    ]
    .into_iter()
    .enumerate()
    {
        let root = format!("/cad/d{}", number + 1);
        let layout = format!("{root}/layout/1");
        let layer = format!("{root}/layer/0");
        let pattern = format!("{root}/linePattern/0");
        let mut lines = vec![];
        for e in seed["elements"].as_array().unwrap() {
            if e["mesh"].is_null() {
                continue;
            }
            let bounds = &e["bounds"];
            if bounds[0][axis].as_f64().unwrap() > value
                || bounds[1][axis].as_f64().unwrap() < value
            {
                continue;
            }
            for points in chains(section(&e["mesh"], axis, value)) {
                let id = format!("{root}/e{}", lines.len() + 1);
                let closed = points.first() == points.last();
                let vertices: Vec<_> = points
                    .iter()
                    .take(points.len() - usize::from(closed))
                    .map(|p| [p[0] * 1000.0, p[1] * 1000.0])
                    .collect();
                lines.push(node(&id,"Snijcontour",json!({"ifccad::entity":{"layer":layer},"ifccad::geom::planarPolyline":{"vertices":vertices,"closed":closed},"ifccad::geom::placement":{"origin":[0,0,0],"xAxis":[1,0,0],"yAxis":[0,1,0]},"openaec::drawingRef":root}),vec![link("depicts",e["id"].as_str().unwrap())]));
            }
        }
        let mut drawing = vec![
            node(
                &root,
                name,
                json!({"ifccad::drawing":{"lengthUnit":"mm","profileVersion":"0.1.0","nextEntityId":lines.len()+1,"nextLayerId":1,"nextLayoutId":2,"nextBlockId":1,"nextLinePatternId":1,"nextSymbolSourceId":1,"nextUcsId":1,"nextModelWindowId":1},"openaec::drawing":{"name":name,"kind":if axis==2{"plan"}else{"section"},"axis":axis,"valueM":value,"layout":layout,"unit":"mm"},"openaec::provenance":provenance("derived","/sources/building-ifc","Werkelijke driehoeksdoorsnede; geen originele bouwtekening, maatvoering of verborgen-lijnprojectie.")}),
                vec![],
            ),
            json!({"path":layout,"attributes":{"ifccad::layout":{"kind":"Model","tabIndex":0}},"children":lines.iter().enumerate().map(|(i,n)|(i.to_string(),n["path"].clone())).collect::<serde_json::Map<_,_>>()}),
            json!({"path":layer,"attributes":{"ifccad::layer":{"name":"0","appearance":{"color":{"rgb":[54,54,62]},"linePattern":pattern,"lineWeight":0.25,"opacity":1}}}}),
            json!({"path":pattern,"attributes":{"ifccad::linePattern":{"name":"Continuous","pattern":[]}}}),
        ];
        drawing[0]["children"] = json!({"model":layout,"layer0":layer,"linePattern0":pattern});
        drawing.extend(lines);
        write(
            files,
            &format!("drawings/{key}.ifcx"),
            &format!("urn:openaec:school:drawing:{key}"),
            &cad_imports,
            drawing,
        );
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn polylines_join_only_connected_edges_and_keep_branches() {
        let edges = vec![
            ([0., 0.], [1., 0.]),
            ([1., 0.], [1., 1.]),
            ([1., 1.], [0., 1.]),
            ([0., 1.], [0., 0.]),
        ];
        let paths = chains(edges);
        assert_eq!(paths.len(), 1);
        assert_eq!(paths[0].first(), paths[0].last());
        assert_eq!(paths[0].len(), 5);
        let paths = chains(vec![
            ([0., 0.], [1., 0.]),
            ([1., 0.], [2., 0.]),
            ([1., 0.], [1., 1.]),
        ]);
        assert_eq!(paths.iter().map(|p| p.len() - 1).sum::<usize>(), 3);
    }
    #[test]
    fn section_uses_true_plane_intersections() {
        let mesh = json!({"points":[[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]],"faceVertexIndices":[0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7]});
        let cut = section(&mesh, 2, 0.5);
        let perimeter: f64 = cut
            .iter()
            .map(|(a, b)| ((a[0] - b[0]).powi(2) + (a[1] - b[1]).powi(2)).sqrt())
            .sum();
        assert!((perimeter - 4.0).abs() < 1e-9);
        assert!(section(&mesh, 2, 2.0).is_empty());
    }
}
