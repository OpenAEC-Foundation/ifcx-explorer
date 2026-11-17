//! Complete curated school model. Original documents are not required at generation time.
use super::{array, desc, doc, link, node, object, optional};
use ifcx_project::{seal_files, Files, ProjectError, Result};
use serde_json::{json, Value};
use std::{collections::BTreeMap, io::Read};
#[path = "building_domains.rs"]
mod domains;
#[path = "structural.rs"]
mod structural;
#[path = "environmental.rs"]
mod environmental;
#[path = "room_contexts.rs"]
mod room_contexts;
#[path = "ground_drawing.rs"]
mod ground_drawing;
#[path="source_drawings.rs"]
mod source_drawings;
#[path="english_drawings.rs"]
mod english_drawings;
pub(super) const SCHEMA: &str = "urn:openaec:school:schema";
pub(super) fn write(files: &mut Files, path: &str, id: &str, imports: &[&str], data: Vec<Value>) {
    let mut d = doc(id, imports, data);
    d["header"]["openaecProfile"] = json!("openaec-building:0.1");
    d["header"]["timestamp"] = json!("2026-10-27T00:00:00Z");
    files.insert(path.into(), serde_json::to_vec(&d).expect("JSON"));
}
pub(super) fn provenance(status: &str, source: &str, note: &str) -> Value {
    json!({"status":status,"source":source,"note":note})
}
fn schemas() -> Value {
    let r = || desc("Reference");
    let s = || desc("String");
    let n = || desc("Real");
    let b = || desc("Boolean");
    let o = || desc("Object");
    let mut d = doc(SCHEMA, &[], vec![]);
    for (name, value) in [
        ("reference::elementRole", s()),
        ("reference::category", s()),
        ("reference::phase", s()),
        ("elementType", r()),
        ("materialLayerSet", r()),
        ("assignedMaterials", array(r())),
        (
            "spatial",
            object(&[("kind", s()), ("elevationM", optional(n()))]),
        ),
        ("type", object(&[("sourceClass", s())])),
        ("material", object(&[("name", s())])),
        (
            "materialLayers",
            object(&[(
                "layers",
                array(object(&[("material", r()), ("thicknessM", n())])),
            )]),
        ),
        ("system", object(&[("members", array(r()))])),
        ("opening", object(&[("host", r()), ("fills", array(r()))])),
        (
            "space",
            object(&[
                ("number", s()),
                ("use", s()),
                ("areaM2", n()),
                ("storey", r()),
                ("boundaryStatus", s()),
            ]),
        ),
        ("properties", o()),
        ("parameters", o()),
        ("pile", o()),
        ("foundation::pilePlan", o()),
        (
            "opps::planView",
            object(&[
                ("plan", r()),
                ("symbolScalePercent", n()),
                ("foregroundLayer", s()),
                ("showGrid", b()),
                ("showTipLevelRegions", b()),
            ]),
        ),
        ("appearance", o()),
        ("bounds", array(array(n()))),
        ("sourcePlacement", array(array(n()))),
        ("coverage", o()),
        ("sounding", o()),
        (
            "foundation",
            object(&[
                ("piles", array(r())),
                ("soundings", array(r())),
                ("sourceGroups", array(o())),
            ]),
        ),
        (
            "cost::estimateItem",
            object(&[
                ("quantity", r()),
                ("rate", n()),
                ("unit", s()),
                ("currency", s()),
                ("total", n()),
                ("status", s()),
                ("assumption", s()),
            ]),
        ),
        (
            "formula",
            object(&[
                ("expression", s()),
                ("inputs", o()),
                ("value", n()),
                ("unit", s()),
                ("status", s()),
                ("assumption", s()),
            ]),
        ),
        (
            "drawing",
            object(&[
                ("name", s()),
                ("kind", s()),
                ("axis", desc("Integer")),
                ("valueM", n()),
                ("layout", r()),
                ("unit", s()),
            ]),
        ),
        ("drawingRef", r()),
        ("annotation", o()),
        ("measurement", o()),
        ("cadPreview", o()),
        ("analysisContext", o()),
        ("spaceRegistration",object(&[("version",desc("Integer")),("status",s()),("drawing",r()),("sourceToModelXY",array(array(n()))),("controlCount",desc("Integer")),("maxResidualM",n()),("controls",array(o()))])),
        ("spaceContext",object(&[("version",desc("Integer")),("status",s()),("room",r()),("drawing",r()),("annotation",r()),("registration",r()),("anchor",array(n())),("sourcePositionMm",array(n())),("focusBounds",array(array(n()))),("radiusM",n()),("method",s()),("members",array(object(&[("element",r()),("role",s()),("evidence",s()),("samples",desc("Integer")),("minDistanceM",n())]))),("displayRegion",optional(o()))])),
        ("environmentalReport", object(&[("version",desc("Integer")),("status",s()),("kind",s()),("date",s()),("source",r()),("page",desc("Integer")),("sourceNumber",s()),("sourceName",s()),("areaM2",n()),("storey",r()),("mappingStatus",s()),("noteNl",s()),("noteEn",s()),("room",optional(r())),("sourceUse",optional(s())),("minPersons",optional(n())),("persons",optional(n())),("requiredFlowDm3S",optional(n())),("requiredM2",optional(n())),("equivalentM2",optional(n())),("sourceVerdict",optional(s())),("windows",optional(array(o())))])),
        ("ventilationBalance", object(&[("version",desc("Integer")),("source",r()),("date",s()),("floors",array(o()))])),
        ("structuralSourceReport", object(&[("version",desc("Integer")),("kind",s()),("source",r()),("drawing",r()),("modelRefs",array(r())),("payload",o())])),
        ("structuralReport", object(&[("beamNumber",optional(desc("Integer"))),("sourceMemberNumber",optional(desc("Integer"))),("outputPages",optional(o())),("element",r()),("member",r()),("drawing",r()),("source",r()),("supports",array(o())),("version",desc("Integer")),("status",s()),("program",s()),("date",s()),("sourceSection",s()),("pages",array(desc("Integer"))),("lengthMm",n()),("modelExtentMm",n()),("widthMm",n()),("heightMm",n()),("material",s()),("reinforcement",s()),("effectiveEMpa",n()),("mapping",o()),("loads",array(o())),("combinations",array(o())),("forces",array(o())),("displacements",array(o())),("bending",array(o())),("coverage",o())])),
        ("assessment", o()),
    ] {
        d["schemas"][format!("openaec::{name}")] = json!({"value":value});
    }
    // These primitive property mappings occur in the upstream Hello Wall example.
    for (name, kind) in [
        ("TypeName", "String"),
        ("IsExternal", "Boolean"),
        ("Volume", "Real"),
        ("Height", "Real"),
    ] {
        d["schemas"][format!("bsi::ifc::prop::{name}")] = json!({"value":desc(kind)});
    }
    d
}
pub fn building_files() -> Result<Files> {
    let mut raw = String::new();
    flate2::read::GzDecoder::new(include_bytes!("../data/building.json.gz").as_slice())
        .read_to_string(&mut raw)
        .map_err(|e| ProjectError::new("SEED_IO", e.to_string()))?;
    let seed: Value =
        serde_json::from_str(&raw).map_err(|e| ProjectError::new("SEED_JSON", e.to_string()))?;
    drop(raw);
    let mut files = Files::new();
    for (path, bytes) in [
        (
            "schemas/ifc-core-v5a.ifcx",
            include_bytes!("../schemas/ifc-core-v5a.ifcx").as_slice(),
        ),
        (
            "schemas/usd-v1.ifcx",
            include_bytes!("../schemas/usd-v1.ifcx").as_slice(),
        ),
        (
            "schemas/ifccad-profile-0.1.0.ifcx",
            include_bytes!("../schemas/ifccad-profile-0.1.0.ifcx").as_slice(),
        ),
    ] {
        files.insert(path.into(), bytes.to_vec());
    }
    // The entrance fixture still exercises the original reference profile.
    let mut reference_schema = super::schemas();
    let attributes = reference_schema["schemas"].as_object_mut().unwrap();
    let origin = &mut attributes.get_mut("openaec::provenance").unwrap()["value"]
        ["objectRestrictions"]["values"];
    origin["sourceClass"] = optional(desc("String"));
    origin["representation"] = optional(desc("String"));
    for (legacy, canonical) in [
        ("openaec::activity", "openaec::planning::activity"),
        ("openaec::cost", "openaec::cost::costItem"),
    ] {
        let schema = attributes.remove(legacy).expect("reference attribute schema");
        attributes.insert(canonical.into(), schema);
    }
    files.insert(
        "schemas/openaec-reference.ifcx".into(),
        serde_json::to_vec(&reference_schema).unwrap(),
    );
    files.insert(
        "schemas/openaec-building.ifcx".into(),
        serde_json::to_vec(&schemas()).unwrap(),
    );
    let imports = [SCHEMA, "urn:openaec:reference:schema", "ifc", "usd"];
    let mut context = vec![
        node(
            "/site",
            "Referentielocatie",
            json!({"bsi::ifc::class":{"code":"IfcSite","uri":"urn:openaec:school:IfcSite"},"openaec::spatial":{"kind":"site"}}),
            vec![],
        ),
        node(
            "/building",
            "OpenAEC Referentieschool",
            json!({"bsi::ifc::class":{"code":"IfcBuilding","uri":"urn:openaec:school:IfcBuilding"},"openaec::spatial":{"kind":"building"}}),
            vec![],
        ),
    ];
    context[0]["children"] = json!({"building":"/building"});
    let mut children = serde_json::Map::new();
    for level in seed["storeys"].as_array().unwrap() {
        let id = level["id"].as_str().unwrap();
        let path = format!("/storeys/{id}");
        children.insert(id.into(), json!(path));
        let mut n = node(
            &path,
            level["name"].as_str().unwrap(),
            json!({"bsi::ifc::class":{"code":"IfcBuildingStorey","uri":"urn:openaec:school:IfcBuildingStorey"},"openaec::spatial":{"kind":"storey","elevationM":level["elevationM"]},"openaec::provenance":provenance("source","/sources/building-ifc","Source level elevation converted from mm to m.")}),
            vec![],
        );
        n["children"] = seed["elements"]
            .as_array()
            .unwrap()
            .iter()
            .filter(|e| e["storey"] == id)
            .enumerate()
            .map(|(i, e)| (format!("element-{i}"), e["id"].clone()))
            .collect::<serde_json::Map<_, _>>()
            .into();
        context.push(n);
    }
    context[1]["children"] = Value::Object(children);
    for typ in seed["types"].as_array().unwrap() {
        context.push(node(typ["id"].as_str().unwrap(),typ["name"].as_str().unwrap(),json!({"bsi::ifc::class":{"code":typ["ifcClass"],"uri":format!("urn:openaec:school:{}",typ["ifcClass"].as_str().unwrap())},"openaec::type":{"sourceClass":typ["class"]},"openaec::properties":typ["properties"],"bsi::ifc::prop::TypeName":typ["name"]}),vec![]));
    }
    for material in seed["materials"].as_array().unwrap() {
        context.push(node(
            material["id"].as_str().unwrap(),
            material["name"].as_str().unwrap(),
            json!({"openaec::material":{"name":material["name"]}}),
            vec![],
        ));
    }
    let mut material_sets = BTreeMap::new();
    for set in seed["materialSets"].as_array().unwrap() {
        let layers: Vec<_> = set["layers"].as_array().unwrap().iter()
            .map(|layer| &layer["material"])
            .collect();
        material_sets.insert(set["id"].as_str().unwrap(), layers);
        context.push(node(
            set["id"].as_str().unwrap(),
            "Materiaalopbouw",
            json!({"openaec::materialLayers":{"layers":set["layers"]}}),
            vec![],
        ));
    }
    for system in seed["systems"].as_array().unwrap() {
        context.push(node(system["id"].as_str().unwrap(),system["name"].as_str().unwrap(),json!({"bsi::ifc::class":{"code":"IfcSystem","uri":"urn:openaec:school:IfcSystem"},"openaec::system":{"members":system["members"]}}),vec![]));
    }
    for opening in seed["openings"].as_array().unwrap() {
        context.push(node(opening["id"].as_str().unwrap(),"Bronopening",json!({"bsi::ifc::class":{"code":"IfcOpeningElement","uri":"urn:openaec:school:IfcOpeningElement"},"openaec::opening":{"host":opening["host"],"fills":opening["fills"]},"openaec::provenance":provenance("source","/sources/building-ifc","Opening is subtracted in source tessellation; not rendered as physical filling.")}),vec![]));
    }
    for room in seed["rooms"].as_array().unwrap() {
        let number = room["number"].as_str().unwrap();
        context.push(node(&format!("/spaces/{number}"),&format!("{number} · {}",room["name"].as_str().unwrap()),json!({"bsi::ifc::class":{"code":"IfcSpace","uri":"urn:openaec:school:IfcSpace"},"openaec::space":{"number":number,"use":room["use"],"areaM2":room["areaM2"],"storey":format!("/storeys/{}",room["storey"].as_str().unwrap()),"boundaryStatus":"not available; room register from plan annotations"},"openaec::provenance":provenance("source","/sources/plans","Room number, use and area from plan annotation; no invented exact boundaries.")}),vec![]));
    }
    let mut models: BTreeMap<&str, Vec<Value>> = BTreeMap::new();
    let mut element_nodes = BTreeMap::new();
    for e in seed["elements"].as_array().unwrap() {
        let id = e["id"].as_str().unwrap();
        let mut origin = provenance("source","/sources/building-ifc","Source model geometry tessellated with openings in world coordinates, metres; source class retained and selected technical semantics mapped explicitly.");
        origin["sourceClass"] = e["class"].clone();
        origin["representation"] = e["geometryStatus"].clone();
        let class = e["ifcClass"].as_str().unwrap();
        let mut attrs = json!({
            "bsi::ifc::class": {
                "code": class,
                "uri": format!("https://identifier.buildingsmart.org/uri/buildingsmart/ifc/4.3/class/{class}")
            },
            "openaec::reference::elementRole": e["role"],
            "openaec::reference::category": e["category"],
            "openaec::reference::phase": e["phase"],
            "openaec::properties": e["properties"],
            "openaec::provenance": origin
        });
        for (field, relation) in [
            ("type", "openaec::elementType"),
            ("materialSet", "openaec::materialLayerSet"),
        ] {
            if let Some(path) = e[field].as_str() {
                attrs[relation] = json!(path);
            }
        }
        let assignments = e["materials"].as_array().unwrap();
        let represented_by_layers = e["materialSet"]
            .as_str()
            .and_then(|path| material_sets.get(path))
            .is_some_and(|layers| layers.iter().copied().eq(assignments));
        if !represented_by_layers && (e["materialSet"].is_string() || !assignments.is_empty()) {
            attrs["openaec::assignedMaterials"] = e["materials"].clone();
        }
        for (source, target) in [
            ("mesh", "usd::usdgeom::mesh"),
            ("bounds", "openaec::bounds"),
            ("appearance", "openaec::appearance"),
            ("sourcePlacementM", "openaec::sourcePlacement"),
            ("parameters", "openaec::parameters"),
            ("pile", "openaec::pile"),
        ] {
            if !e[source].is_null() {
                attrs[target] = e[source].clone();
            }
        }
        if let Some(external) = e["properties"]
            .as_object()
            .and_then(|sets| sets.values().find_map(|ps| ps.get("IsExternal")))
            .filter(|v| v.is_boolean())
        {
            attrs["bsi::ifc::prop::IsExternal"] = external.clone();
        }
        let mut n = node(id, e["name"].as_str().unwrap(), attrs, vec![]);
        if let Some(kids) = e["children"].as_array() {
            if !kids.is_empty() {
                n["children"] = kids
                    .iter()
                    .enumerate()
                    .map(|(i, c)| (format!("part-{i}"), c.clone()))
                    .collect::<serde_json::Map<_, _>>()
                    .into();
            }
        }
        element_nodes.insert(id.to_string(), n.clone());
        let kind = if e["category"] == "Installaties" {
            "services"
        } else if e["category"] == "Fundering" {
            "foundation"
        } else {
            "architecture"
        };
        models.entry(kind).or_default().push(n);
    }
    write(
        &mut files,
        "models/context.ifcx",
        "urn:openaec:school:context",
        &imports,
        context,
    );
    for (kind, data) in models {
        write(
            &mut files,
            &format!("models/{kind}.ifcx"),
            &format!("urn:openaec:school:{kind}"),
            &imports,
            data,
        );
    }
    let sources = vec![
        node("/sources/building-physics", "Bouwfysisch bronrapport", json!({"openaec::source":{"document":"ABB-21 building-regulations report; daylight and ventilation; 27 October 2023","pages":[6,7,8,9,10,11],"embedded":false}}), vec![]),
        node(
            "/sources/building-ifc",
            "Gecureerd IFC-bronmodel",
            json!({"openaec::source":{"document":"Architectural IFC2X3; curated technical subset","pages":[],"embedded":false}}),
            vec![],
        ),
        node(
            "/sources/plans",
            "Bronplattegronden",
            json!({"openaec::source":{"document":"BP-21 / BP-22 room annotations; PP-21 pile schedule","pages":[1],"embedded":false}}),
            vec![],
        ),
        node(
            "/sources/geotechnical",
            "Sonderingen",
            json!({"openaec::source":{"document":"Six GEF-CPT profiles; selected numeric measurements","pages":[],"embedded":false}}),
            vec![],
        ),
        node(
            "/sources/structure",
            "Constructief bronrapport",
            json!({"openaec::source":{"document":"CB-21 sections 5.2 and 5.3; Appendix A foundation groups 1-19; CP-21 structural plan","pages":[6,7,8,9,12,13,14,15,17,20,21,22,23,24,25,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61,62,63,64,65,66,67,68,69,70,71,72,73,74,75,76,77,78,79,80,81,82,83,84,85],"embedded":false}}),
            vec![],
        ),
    ];
    write(
        &mut files,
        "sources/register.ifcx",
        "urn:openaec:school:sources",
        &imports,
        sources,
    );
    let mut ground:Vec<Value>=seed["soundings"].as_array().unwrap().iter().map(|s|node(s["id"].as_str().unwrap(),s["name"].as_str().unwrap(),json!({"openaec::sounding":s,"openaec::provenance":provenance("source","/sources/geotechnical","Numeric GEF columns by quantity code; original ground level retained; no XY registration where absent in source.")}),vec![])).collect();
    let piles: Vec<Value> = seed["elements"]
        .as_array()
        .unwrap()
        .iter()
        .filter(|e| !e["pile"].is_null())
        .map(|e| e["id"].clone())
        .collect();
    let soundings: Vec<Value> = seed["soundings"]
        .as_array()
        .unwrap()
        .iter()
        .map(|s| s["id"].clone())
        .collect();
    let pile_input: Value = serde_json::from_str(include_str!("../data/pile-integration.json")).expect("curated pile integration input");
    let links = pile_input["loads"].as_array().unwrap().iter().map(|l| link("loads", l["element"].as_str().unwrap())).collect();
    ground.push(node("/ground/pile-plan-integration", "TESTPROJECT – synthetische draagkracht", json!({"openaec::foundation::pilePlan":pile_input,"openaec::provenance":provenance("synthetic-integration-test","/sources/plans","PP-21 loads are source-derived; ST-2 placement has an illustrative model anchor; capacities are fictional test values, not engineering advice.")}),links));
    ground.push(node(
        "/studios/opps/plan-view",
        "Pile Plan Studio plan view",
        json!({"openaec::opps::planView": {
            "plan": "/ground/pile-plan-integration",
            "symbolScalePercent": 100,
            "foregroundLayer": "load-points",
            "showGrid": true,
            "showTipLevelRegions": true
        }}),
        vec![],
    ));
    ground.push(node("/ground/foundation","Funderings- en ondergrondmodel",json!({"openaec::foundation":{"piles":piles,"soundings":soundings,"sourceGroups":seed["pileGroups"]},"openaec::provenance":provenance("derived","/sources/plans","36 planned piles match source schedule; 35 existing piles retained separately. Source GEF profiles lack XY coordinates; no false nearest-sounding assignment.")}),vec![]));
    write(
        &mut files,
        "ground/foundation.ifcx",
        "urn:openaec:school:ground",
        &imports,
        ground,
    );
    domains::add(&mut files, &seed, &element_nodes)?;
    // Drawing baselines include source room facts as well as physical identities.
    let context_document: Value = serde_json::from_slice(&files["models/context.ifcx"]).unwrap();
    for room in context_document["data"].as_array().unwrap().iter().filter(|n|n["attributes"].get("openaec::space").is_some()) {
        element_nodes.insert(room["path"].as_str().unwrap().to_owned(), room.clone());
    }
    ground_drawing::enrich(&mut files, &seed, &element_nodes)?;
    source_drawings::enrich(&mut files, &element_nodes)?;
    english_drawings::enrich(&mut files)?;
    structural::add(&mut files, &element_nodes)?;
    environmental::add(&mut files, &element_nodes)?;
    room_contexts::add(&mut files, &element_nodes)?;
    let mut root = doc(
        "urn:openaec:school:project",
        &[],
        vec![node(
            "/project",
            "OpenAEC Referentieschool",
            json!({"bsi::ifc::class":{"code":"IfcProject","uri":"urn:openaec:school:IfcProject"},"openaec::project":{"status":"experimental-reference","scope":"Complete curated source building; room register, systems, materials, foundations and linked example project domains.","sourceToDisplay":"IFC world coordinates baked into meshes, metres, Z up; drawing coordinates in mm. No implied geographic registration of GEF profiles."},"openaec::coverage":{"inventory":seed["meta"]["inventory"],"pileInventory":seed["meta"]["pileInventory"],"issues":seed["diagnostics"],"roomBoundaryStatus":"unavailable","sourceSchema":seed["meta"]["sourceSchema"]}}),
            vec![],
        )],
    );
    root["data"][0]["children"] = json!({"site":"/site","foundationStudy":"/ground/foundation"});
    let ids: Vec<_> = files
        .values()
        .filter_map(|b| serde_json::from_slice::<Value>(b).ok())
        .filter_map(|d| d["header"]["id"].as_str().map(str::to_string))
        .filter(|id| id.starts_with("urn:openaec:school:") && !id.ends_with(":schema"))
        .map(|uri| json!({"uri":uri}))
        .collect();
    root["imports"] = json!(ids);
    files.insert("project.ifcx".into(), serde_json::to_vec(&root).unwrap());
    let mut files = seal_files(
        "urn:openaec:reference:school",
        "urn:openaec:school:project",
        files,
    )?;
    let mut manifest: Value = serde_json::from_slice(&files["manifest.json"]).unwrap();
    manifest["requiredProfiles"] = json!(["openaec-reference:0.1", "openaec-building:0.1"]);
    files.insert(
        "manifest.json".into(),
        serde_json::to_vec_pretty(&manifest).unwrap(),
    );
    Ok(files)
}
