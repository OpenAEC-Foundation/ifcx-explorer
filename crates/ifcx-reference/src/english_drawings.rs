//! English demonstration text; reviewed source seeds and technical geometry stay unchanged.
use ifcx_project::{Files, Result};
use serde_json::{json, Value};
use std::collections::BTreeMap;

pub(super) fn enrich(files: &mut Files) -> Result<()> {
    let names: Vec<_> = files
        .keys()
        .filter(|p| p.starts_with("drawings/") && p.ends_with(".ifcx"))
        .cloned()
        .collect();
    for name in names {
        let mut document: Value = serde_json::from_slice(&files[&name]).map_err(|e| {
            ifcx_project::ProjectError::new("ENGLISH_CAD_TEXT", format!("{name}: {e}"))
        })?;
        present(&mut document);
        files.insert(
            name,
            serde_json::to_vec(&document).expect("translated drawing JSON"),
        );
    }
    Ok(())
}
fn text_value(t: &Value) -> String {
    t["content"]
        .as_array()
        .into_iter()
        .flatten()
        .map(|p| {
            p["inlines"]
                .as_array()
                .into_iter()
                .flatten()
                .filter_map(|r| r["text"].as_str())
                .collect::<String>()
        })
        .collect::<Vec<_>>()
        .join("\n")
}
fn catalogue() -> &'static BTreeMap<String, String> {
    static C: std::sync::OnceLock<BTreeMap<String, String>> = std::sync::OnceLock::new();
    C.get_or_init(|| {
        serde_json::from_str(include_str!("../data/demo/english-text.json"))
            .expect("reviewed CAD text catalogue")
    })
}
fn annotation(attrs: &mut serde_json::Map<String, Value>) -> &mut serde_json::Map<String, Value> {
    attrs
        .entry("openaec::annotation")
        .or_insert_with(|| json!({"kind":"demonstration-text-edit"}))
        .as_object_mut()
        .expect("CAD annotation object")
}
fn retain_source(attrs: &mut serde_json::Map<String, Value>, original: &Value, placement: &Value) {
    let note = annotation(attrs);
    note.entry("demoTextEdit").or_insert_with(||json!({"language":"en","status":"derived-demonstration-text","sourceText":text_value(original),"sourceContent":original["content"],"sourcePlacement":placement,"sourceHeight":original["height"],"sourceWrapWidth":original["wrapWidth"],"method":"English presentation and room-label layout only; source technical geometry, measurements and links are unchanged."}));
}
fn widen(t: &mut Value) {
    let h = t["height"].as_f64().unwrap_or(1.0);
    let count = text_value(t)
        .lines()
        .map(|l| l.chars().count())
        .max()
        .unwrap_or(1) as f64;
    let width = (h * (count + 3.0) * 1.1).max(t["wrapWidth"].as_f64().unwrap_or(0.0));
    t["wrapWidth"] = json!(width);
}
fn separate_curated_dimension_text(nodes: &mut [Value]) {
    // Two reviewed 240 mm labels touch the following 160/90 mm label in the
    // demo focus views. Move only the text; retain every line and measurement.
    for path in ["/cad/d8/e8657", "/cad/d1/e14659"] {
        let Some(dimension) = nodes.iter().position(|n| n["path"] == path) else {
            continue;
        };
        let a = &nodes[dimension]["attributes"];
        if a["openaec::annotation"]["demoDimensionTextEdit"].is_object()
            || a["openaec::measurement"]["value"]
                .as_f64()
                .is_none_or(|v| (v - 240.0).abs() > 0.001)
        {
            continue;
        }
        let picture_path = format!("{path}/graphics/p7");
        let Some(picture) = nodes.iter().position(|n| n["path"] == picture_path) else {
            continue;
        };
        let pa = &nodes[picture]["attributes"];
        if text_value(&pa["ifccad::mText"]) != "240"
            || pa["ifccad::mText"]["attachment"] != "topLeft"
        {
            continue;
        }
        let original_text = pa["ifccad::mText"].clone();
        let original_place = pa["ifccad::geom::placement"].clone();
        let Some(x) = original_place["origin"][0].as_f64() else {
            continue;
        };
        let Some(y) = original_place["origin"][1].as_f64() else {
            continue;
        };
        let original_placement = a["ifccad::dimension"]["textPlacement"].clone();
        let mut placement = original_placement.clone();
        if placement["kind"] == "explicit" {
            let Some(px) = placement["position"][0].as_f64() else {
                continue;
            };
            placement["position"][0] = json!(px - 180.0);
        } else {
            // The source snapshot supplies the existing top-left text anchor.
            // Explicit placement is supported by the native IFCX reader.
            placement = json!({"kind":"explicit","position":[x - 180.0,y],"rotation":0.0,"attachment":"topLeft"});
        }
        let attrs = nodes[dimension]["attributes"].as_object_mut().unwrap();
        attrs.get_mut("ifccad::dimension").unwrap()["textPlacement"] = placement;
        annotation(attrs).insert("demoDimensionTextEdit".into(), json!({
            "status":"derived-demonstration-presentation",
            "method":"Separate adjacent short dimension labels; text only, shifted left in the dimension plane.",
            "offsetMm":[-180.0,0.0],
            "sourceTextPlacement":original_placement,
            "graphicsText":picture_path
        }));
        let attrs = nodes[picture]["attributes"].as_object_mut().unwrap();
        retain_source(attrs, &original_text, &original_place);
        attrs.get_mut("ifccad::geom::placement").unwrap()["origin"][0] = json!(x - 180.0);
        annotation(attrs).get_mut("demoTextEdit").unwrap()["layout"] = json!({
            "method":"dimension text separation","dimension":path,"offsetMm":[-180.0,0.0]
        });
    }
}
fn present(document: &mut Value) {
    let translations = catalogue();
    let Some(nodes) = document["data"].as_array_mut() else {
        return;
    };
    separate_curated_dimension_text(nodes);
    let mut rooms: BTreeMap<String, Vec<usize>> = BTreeMap::new();
    for (index, node) in nodes.iter_mut().enumerate() {
        let Some(attrs) = node["attributes"].as_object_mut() else {
            continue;
        };
        if attrs
            .get("openaec::annotation")
            .and_then(|v| v.get("demoTextEdit"))
            .is_some()
        {
            continue;
        }
        if let Some(old) = attrs
            .get("openaec::label")
            .and_then(Value::as_str)
            .and_then(|s| translations.get(s))
            .cloned()
        {
            attrs.insert("openaec::label".into(), json!(old));
        }
        if let Some(drawing) = attrs.get_mut("openaec::drawing") {
            if let Some(title) = drawing["name"]
                .as_str()
                .and_then(|s| translations.get(s))
                .cloned()
            {
                drawing["name"] = json!(title);
            }
            annotation(attrs)
                .entry("report")
                .or_insert_with(|| json!({}))["presentationLanguage"] = json!("en");
        }
        let Some(original) = attrs.get("ifccad::mText").cloned() else {
            continue;
        };
        let place = attrs
            .get("ifccad::geom::placement")
            .cloned()
            .unwrap_or(Value::Null);
        let t = attrs.get_mut("ifccad::mText").unwrap();
        let mut changed = false;
        for paragraph in t["content"].as_array_mut().into_iter().flatten() {
            for run in paragraph["inlines"].as_array_mut().into_iter().flatten() {
                if let Some(value) = run["text"].as_str().and_then(|s| translations.get(s)) {
                    run["text"] = json!(value);
                    changed = true;
                }
            }
        }
        if changed {
            widen(t);
            retain_source(attrs, &original, &place);
        }
        if attrs
            .get("openaec::annotation")
            .and_then(|v| v["kind"].as_str())
            == Some("source-room-label")
        {
            if let Some(room) = attrs
                .get("openaec::links")
                .and_then(Value::as_array)
                .into_iter()
                .flatten()
                .filter(|l| l["relation"] == "annotates")
                .filter_map(|l| l["target"].as_str())
                .find(|s| s.starts_with("/spaces/"))
            {
                rooms.entry(room.to_owned()).or_default().push(index);
            }
        }
    }
    for (_, mut indices) in rooms {
        if indices.len() < 2 {
            continue;
        }
        indices.sort_by(|a, b| {
            nodes[*b]["attributes"]["ifccad::geom::placement"]["origin"][1]
                .as_f64()
                .unwrap_or(0.0)
                .total_cmp(
                    &nodes[*a]["attributes"]["ifccad::geom::placement"]["origin"][1]
                        .as_f64()
                        .unwrap_or(0.0),
                )
        });
        // Keep the top source anchor (the room number) fixed: moving presentation
        // labels must not shift the registered room anchor or inferred room region.
        let mut cursor = nodes[indices[0]]["attributes"]["ifccad::geom::placement"]["origin"][1]
            .as_f64()
            .unwrap_or(0.0);
        for (row, index) in indices.into_iter().enumerate() {
            let attrs = nodes[index]["attributes"].as_object_mut().unwrap();
            let original = attrs["ifccad::mText"].clone();
            let place = attrs["ifccad::geom::placement"].clone();
            retain_source(attrs, &original, &place);
            let t = attrs.get_mut("ifccad::mText").unwrap();
            let h = t["height"].as_f64().unwrap_or(90.0);
            let h = if row == 0 { h } else { h.min(80.0) };
            t["height"] = json!(h);
            widen(t);
            attrs.get_mut("ifccad::geom::placement").unwrap()["origin"][1] = json!(cursor);
            annotation(attrs).get_mut("demoTextEdit").unwrap()["layout"] = json!({"method":"single-line labels with explicit vertical spacing","row":row,"gapFactor":1.9});
            cursor -= h * 1.9;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn label(id: &str, text: &str, y: f64) -> Value {
        json!({"path":id,"attributes":{"ifccad::mText":{"height":90.0,"wrapWidth":500.0,"attachment":"topLeft","content":[{"inlines":[{"kind":"run","text":text}]}]},"ifccad::geom::placement":{"origin":[1000.0,y,0.0],"xAxis":[1,0,0],"yAxis":[0,1,0]},"openaec::label":text,"openaec::annotation":{"kind":"source-room-label","status":"source"},"openaec::links":[{"relation":"annotates","target":"/spaces/0.16"}]}})
    }
    fn text(node: &Value) -> String {
        node["attributes"]["ifccad::mText"]["content"]
            .as_array()
            .unwrap()
            .iter()
            .flat_map(|p| p["inlines"].as_array().unwrap())
            .filter_map(|r| r["text"].as_str())
            .collect::<Vec<_>>()
            .join("")
    }
    #[test]
    fn english_drawings_translate_without_changing_links_or_technical_values() {
        let mut d = json!({"data":[label("/label","Groepsruimte 7",0.0),{"path":"/line","attributes":{"ifccad::geom::lineSegment":{"start":[0,0],"end":[8180,0]},"ifccad::dimension":{"value":8180}}}]});
        let before = d.clone();
        present(&mut d);
        assert_eq!(text(&d["data"][0]), "Classroom 7");
        let once = d.clone();
        present(&mut d);
        assert_eq!(d, once, "presentation must be idempotent");
        assert_eq!(
            d["data"][0]["attributes"]["openaec::links"],
            before["data"][0]["attributes"]["openaec::links"]
        );
        assert_eq!(d["data"][1], before["data"][1]);
        assert_eq!(
            d["data"][0]["attributes"]["openaec::annotation"]["demoTextEdit"]["sourceText"],
            "Groepsruimte 7"
        );
    }
    #[test]
    fn curated_short_dimension_text_moves_without_changing_measurements_or_lines() {
        for (path, placement) in [
            ("/cad/d8/e8657", json!({"kind":"styleDriven"})),
            (
                "/cad/d1/e14659",
                json!({"kind":"explicit","position":[-190.0,126.0],"rotation":0.0,"attachment":"topLeft"}),
            ),
        ] {
            let mut d = json!({"data":[
                {"path":path,"children":{"graphics":format!("{path}/graphics")},"attributes":{
                    "ifccad::dimension":{"definition":{"kind":"linear","firstPoint":[-240,90,0],"secondPoint":[0,90,0],"dimensionLinePoint":[0,0],"directionAngle":0.0},"textPlacement":placement,"label":{"kind":"generated"}},
                    "openaec::measurement":{"value":240.0,"unit":"mm"},"openaec::links":[{"relation":"measures","target":"/elements/wall"}],"ifccad::geom::placement":{"origin":[1000,2000,0]}}},
                {"path":format!("{path}/graphics/p7"),"attributes":{"ifccad::dimensionGraphicsPart":{},"ifccad::mText":{"height":125.0,"wrapWidth":303.0,"attachment":"topLeft","content":[{"inlines":[{"kind":"run","text":"240"}]}]},"ifccad::geom::placement":{"origin":[-246.0,210.0,0.0],"xAxis":[1,0,0],"yAxis":[0,1,0]}}},
                {"path":format!("{path}/graphics/p0"),"attributes":{"ifccad::geom::lineSegment":{"start":[0,0,0],"end":[240,0,0]}}}
            ]});
            let before = d.clone();
            present(&mut d);
            assert_eq!(
                d["data"][1]["attributes"]["ifccad::geom::placement"]["origin"][0],
                -426.0
            );
            assert_eq!(text(&d["data"][1]), "240");
            assert_eq!(d["data"][2], before["data"][2]);
            for key in [
                "openaec::measurement",
                "openaec::links",
                "ifccad::geom::placement",
            ] {
                assert_eq!(
                    d["data"][0]["attributes"][key],
                    before["data"][0]["attributes"][key]
                );
            }
            assert_eq!(
                d["data"][0]["attributes"]["ifccad::dimension"]["definition"],
                before["data"][0]["attributes"]["ifccad::dimension"]["definition"]
            );
            assert_eq!(
                d["data"][0]["attributes"]["openaec::annotation"]["demoDimensionTextEdit"]
                    ["sourceTextPlacement"],
                placement
            );
            assert_eq!(
                d["data"][1]["attributes"]["openaec::annotation"]["demoTextEdit"]
                    ["sourcePlacement"],
                before["data"][1]["attributes"]["ifccad::geom::placement"]
            );
            let once = d.clone();
            present(&mut d);
            assert_eq!(d, once);
        }
    }
    #[test]
    fn english_drawings_room_labels_have_single_line_width_and_clear_vertical_spacing() {
        let mut d = json!({"data":[label("/number","0.16",0.0),label("/name","Groepsruimte 7",-120.0),label("/area","51,11 m²",-240.0),label("/use","Verblijfsruimte",-360.0)]});
        let before = d.clone();
        present(&mut d);
        let rows = d["data"].as_array().unwrap();
        assert_eq!(text(&rows[2]), "51.11 m²");
        for (i, row) in rows.iter().enumerate() {
            let a = &row["attributes"];
            let h = a["ifccad::mText"]["height"].as_f64().unwrap();
            assert!(
                a["ifccad::mText"]["wrapWidth"].as_f64().unwrap()
                    >= text(row).chars().count() as f64 * h
            );
            assert_eq!(
                a["openaec::links"],
                before["data"][i]["attributes"]["openaec::links"]
            );
            if i > 0 {
                let previous = &rows[i - 1]["attributes"];
                let y0 = previous["ifccad::geom::placement"]["origin"][1]
                    .as_f64()
                    .unwrap();
                let y1 = a["ifccad::geom::placement"]["origin"][1].as_f64().unwrap();
                assert!(y0 - y1 >= previous["ifccad::mText"]["height"].as_f64().unwrap() * 1.8);
            }
        }
    }
}
