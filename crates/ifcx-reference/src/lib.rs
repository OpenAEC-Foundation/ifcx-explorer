//! Curated entrance reference. Private source files are never embedded.
mod building;
pub use building::building_files;
use ifcx_project::{node_fingerprint, seal_files, Files, Result};
use serde_json::{json, Value};
fn doc(id: &str, imports: &[&str], data: Vec<Value>) -> Value {
    json!({"header":{"id":id,"ifcxVersion":"ifcx_alpha","dataVersion":"0.1.0","openaecProfile":"openaec-reference:0.1","author":"OpenAEC Foundation","timestamp":"2026-10-26T00:00:00Z"},"imports":imports.iter().map(|uri|json!({"uri":uri})).collect::<Vec<_>>(),"schemas":{},"data":data})
}
fn node(path: &str, label: &str, mut attrs: Value, links: Vec<Value>) -> Value {
    attrs["openaec::label"] = json!(label);
    if !links.is_empty() {
        attrs["openaec::links"] = json!(links);
    }
    json!({"path":path,"attributes":attrs})
}
fn link(relation: &str, target: &str) -> Value {
    json!({"relation":relation,"target":target})
}
fn desc(kind: &str) -> Value {
    json!({"dataType":kind})
}
fn object(fields: &[(&str, Value)]) -> Value {
    let values: serde_json::Map<String, Value> = fields
        .iter()
        .map(|(k, v)| (k.to_string(), v.clone()))
        .collect();
    json!({"dataType":"Object","objectRestrictions":{"values":values}})
}
fn array(value: Value) -> Value {
    json!({"dataType":"Array","arrayRestrictions":{"value":value}})
}
fn optional(mut v: Value) -> Value {
    v["optional"] = json!(true);
    v
}
// Both the legacy entrance and the school carry the same released field definitions.
fn studio_schema(key: &str) -> Value {
    static RELEASE: std::sync::OnceLock<Value> = std::sync::OnceLock::new();
    let release = RELEASE.get_or_init(|| {
        serde_json::from_str(include_str!("../schemas/studios.json")).expect("Studio schema JSON")
    });
    release["schemas"]
        .get(key)
        .expect("pinned Studio definition")
        .clone()
}

fn schemas() -> Value {
    let mut d = doc("urn:openaec:reference:schema", &[], vec![]);
    let r = || desc("Reference");
    let s = || desc("String");
    let n = || desc("Real");
    for (name, value) in [
        ("label", s()),
        (
            "links",
            array(object(&[("relation", s()), ("target", r())])),
        ),
        (
            "member",
            object(&[
                ("lengthMm", n()),
                ("profile", s()),
                ("massKgPerM", n()),
                ("status", s()),
            ]),
        ),
        (
            "provenance",
            object(&[("status", s()), ("note", s()), ("source", optional(r()))]),
        ),
        (
            "analysisNode",
            object(&[
                ("position", array(n())),
                ("unit", s()),
                ("supportNote", s()),
            ]),
        ),
        (
            "analysisMember",
            object(&[
                ("start", r()),
                ("end", r()),
                ("lengthMm", n()),
                ("profile", s()),
            ]),
        ),
        (
            "calculation",
            object(&[
                ("status", s()),
                ("method", s()),
                ("unityCheck", n()),
                ("combination", s()),
            ]),
        ),
        (
            "source",
            object(&[
                ("document", s()),
                ("pages", array(desc("Integer"))),
                ("embedded", desc("Boolean")),
            ]),
        ),
        (
            "profile",
            object(&[
                ("name", s()),
                ("material", s()),
                ("areaMm2", n()),
                ("iyMm4", n()),
                ("massKgPerM", n()),
            ]),
        ),
        (
            "derivation",
            object(&[
                ("method", s()),
                (
                    "inputs",
                    array(object(&[("target", r()), ("fingerprint", s())])),
                ),
            ]),
        ),
        (
            "result",
            object(&[
                ("value", n()),
                ("unit", s()),
                ("status", s()),
                ("combination", s()),
            ]),
        ),
        (
            "load",
            object(&[
                ("member", r()),
                ("case", s()),
                ("kind", s()),
                ("value", n()),
                ("unit", s()),
                ("offsetMm", n()),
                ("lengthMm", n()),
            ]),
        ),
        (
            "project",
            object(&[("status", s()), ("scope", s()), ("sourceToDisplay", s())]),
        ),
    ] {
        d["schemas"][format!("openaec::{name}")] = json!({"value":value});
    }
    // Keep the original attribute names in the historical entrance fixture.
    for (name, shared) in [
        ("quantity", "openaec::quantity"),
        ("cost", "openaec::cost::costItem"),
        ("activity", "openaec::planning::activity"),
    ] {
        d["schemas"][format!("openaec::{name}")] = studio_schema(shared);
    }
    d
}
fn provenance(status: &str, note: &str) -> Value {
    json!({"status":status,"note":note,"source":"/sources/structure"})
}
fn derivation(inputs: &[&Value], method: &str) -> Value {
    json!({"method":method,"inputs":inputs.iter().map(|v|{let parsed=serde_json::from_value((*v).clone()).expect("node");json!({"target":v["path"],"fingerprint":node_fingerprint(&parsed)})}).collect::<Vec<_>>()})
}
fn beam_mesh() -> Value {
    let section = [
        [-81.5, -118.5],
        [18.5, -118.5],
        [18.5, -103.5],
        [-66.5, -103.5],
        [-66.5, 181.5],
        [-81.5, 181.5],
    ];
    let mut points = vec![];
    for x in [0.0, 5.2] {
        for [y, z] in section {
            points.push(json!([x, y / 1000.0, 2.7 + z / 1000.0]));
        }
    }
    let mut faces: Vec<usize> = vec![];
    for i in 1..5 {
        faces.extend([0, i + 1, i, 6, 6 + i, 6 + i + 1]);
    }
    for i in 0..6 {
        let j = (i + 1) % 6;
        faces.extend([i, j, j + 6, i, j + 6, i + 6]);
    }
    json!({"points":points,"faceVertexIndices":faces,"faceVertexCounts":vec![3;faces.len()/3]})
}
fn column_mesh() -> Value {
    let mut points = vec![];
    let mut faces = vec![];
    // Fixed reviewed 32-facet rings. Platform libm sin/cos differ in their last bits,
    // which changes the mesh fingerprint and all downstream derivation hashes.
    let section: Vec<[f64; 2]> =
        serde_json::from_str(include_str!("entrance-column-section.json")).expect("column section");
    for z in [0.0, 2.7] {
        for [x, y] in &section {
            points.push(json!([x, y, z]));
        }
    }
    for i in 0..32 {
        let j = (i + 1) % 32;
        faces.extend([
            i,
            j,
            j + 64,
            i,
            j + 64,
            i + 64,
            32 + i,
            96 + j,
            32 + j,
            32 + i,
            96 + i,
            96 + j,
            i,
            32 + j,
            j,
            i,
            32 + i,
            32 + j,
            64 + i,
            64 + j,
            96 + j,
            64 + i,
            96 + j,
            96 + i,
        ]);
    }
    json!({"points":points,"faceVertexIndices":faces,"faceVertexCounts":vec![3;faces.len()/3]})
}
fn put(files: &mut Files, path: &str, value: Value) {
    files.insert(
        path.into(),
        serde_json::to_vec_pretty(&value).expect("JSON"),
    );
}
pub fn reference_files() -> Result<Files> {
    let mut files = Files::new();
    files.insert(
        "schemas/ifc-core-v5a.ifcx".into(),
        include_bytes!("../schemas/ifc-core-v5a.ifcx").to_vec(),
    );
    files.insert(
        "schemas/usd-v1.ifcx".into(),
        include_bytes!("../schemas/usd-v1.ifcx").to_vec(),
    );
    files.insert(
        "schemas/ifccad-profile-0.1.0.ifcx".into(),
        include_bytes!("../schemas/ifccad-profile-0.1.0.ifcx").to_vec(),
    );
    put(&mut files, "schemas/openaec-reference.ifcx", schemas());
    let common = ["urn:openaec:reference:schema"];
    put(
        &mut files,
        "bronnen/register.ifcx",
        doc(
            "urn:openaec:reference:sources",
            &common,
            vec![node(
                "/sources/structure",
                "Constructieve bron",
                json!({"openaec::source":{"document":"2044-CB-21 Constructieberekening Bijlage A, paragraaf 5.4","pages":[88,90,94,95,96],"embedded":false},"openaec::provenance":provenance("source","Gecureerde transcriptie; oorspronkelijke PDF blijft privé.")}),
                vec![
                    link("documents", "/model/beam"),
                    link("documents", "/model/column"),
                ],
            )],
        ),
    );
    let mut physical = vec![];
    for (key, label, class, length, profile, mass, mesh) in [
        (
            "beam",
            "Entree ligger",
            "IfcBeam",
            5200,
            "L300X100X15",
            45.3,
            beam_mesh(),
        ),
        (
            "column",
            "Entree kolom",
            "IfcColumn",
            2700,
            "Ø76×4",
            7.0,
            column_mesh(),
        ),
    ] {
        physical.push(node(&format!("/model/{key}"),label,json!({"bsi::ifc::class":{"code":class,"uri":format!("https://identifier.buildingsmart.org/uri/buildingsmart/ifc/4.3/class/{class}")},"openaec::member":{"lengthMm":length,"profile":profile,"massKgPerM":mass,"status":"derived"},"openaec::provenance":provenance("derived",if key=="beam"{"Eén fysiek object voor bronstaven 2 en 3; groeperingsaanname. Hoekprofiel als veelvlak zonder afrondingen."}else{"Bronstaaf 1; buis met 32 facetten, geen exacte BRep."}),"usd::usdgeom::mesh":mesh}),vec![]));
    }
    put(
        &mut files,
        "modellen/entree.ifcx",
        doc(
            "urn:openaec:reference:model",
            &["urn:openaec:reference:schema", "ifc", "usd"],
            physical.clone(),
        ),
    );
    let mut analysis = vec![];
    for (i, x, z, support) in [
        (1, 5200, -2700, "Tx en Tz vast"),
        (2, 0, 0, "Tx en Tz vast"),
        (3, 2700, 0, "Verticale steun, afgeleid uit brondiagram"),
        (4, 4700, 0, "Vrij"),
        (5, 5200, 0, "Vrij"),
    ] {
        analysis.push(node(&format!("/analysis/n{i}"),&format!("Knoop {i}"),json!({"openaec::analysisNode":{"position":[x,z],"unit":"mm","supportNote":support},"openaec::provenance":provenance("source","Broncoördinaten X/Z, ongewijzigd.")}),vec![]));
    }
    for (i, a, b, length, profile, key) in [
        (1, 1, 5, 2700, "Ø76×4", "column"),
        (2, 2, 4, 4700, "L300X100X15", "beam"),
        (3, 4, 5, 500, "L300X100X15", "beam"),
    ] {
        analysis.push(node(&format!("/analysis/m{i}"),&format!("Staaf {i}"),json!({"openaec::analysisMember":{"start":format!("/analysis/n{a}"),"end":format!("/analysis/n{b}"),"lengthMm":length,"profile":profile},"openaec::provenance":provenance("source","Bronstaaf uit XFrame2D; geen nieuwe solverberekening.")}),vec![link("analyses",&format!("/model/{key}"))]));
    }
    for (key, name, area, iy, mass) in [
        ("angle", "L300X100X15", 5775.0, 53948297.0, 45.3),
        ("tube", "Ø76×4", 897.2, 578309.0, 7.0),
    ] {
        analysis.push(node(&format!("/analysis/profiles/{key}"),name,json!({"openaec::profile":{"name":name,"material":"S235","areaMm2":area,"iyMm4":iy,"massKgPerM":mass},"openaec::provenance":provenance("source","Profieltabel pagina 88; niet uit de mesh berekend.")}),vec![]));
    }
    for (i, member, kind, value, unit, offset, length) in [
        (1, 1, "selfWeight", -0.069, "kN/m", 0, 2700),
        (2, 2, "selfWeight", -0.445, "kN/m", 0, 4700),
        (3, 2, "distributed", -2.6, "kN/m", 0, 4700),
        (4, 2, "patch", -6.2, "kN/m", 2100, 300),
        (5, 2, "patch", -6.2, "kN/m", 4400, 300),
        (6, 2, "point", -2.0, "kN", 0, 0),
        (7, 2, "point", -2.0, "kN", 2100, 0),
        (8, 2, "point", -2.0, "kN", 2400, 0),
        (9, 2, "point", -2.0, "kN", 4400, 0),
        (10, 3, "selfWeight", -0.445, "kN/m", 0, 500),
        (11, 3, "distributed", -8.8, "kN/m", 0, 500),
    ] {
        analysis.push(node(&format!("/analysis/loads/{i}"),&format!("Bronbelasting {i}"),json!({"openaec::load":{"member":format!("/analysis/m{member}"),"case":"Permanent","kind":kind,"value":value,"unit":unit,"offsetMm":offset,"lengthMm":length},"openaec::provenance":provenance("source","Pagina 90, bronrichting; transcriptie, geen solverinvoercontract.")}),vec![]));
    }
    put(
        &mut files,
        "analyse/raamwerk.ifcx",
        doc("urn:openaec:reference:analysis", &common, analysis),
    );
    let mut quantities = vec![];
    let mut costs = vec![];
    let mut calculations = vec![];
    for (i, key, length, mass, uc) in [(0, "beam", 5.2, 45.3, 0.28), (1, "column", 2.7, 7.0, 0.26)]
    {
        let qty = node(
            &format!("/quantities/{key}-mass"),
            &format!("Massa {key}"),
            json!({"openaec::quantity":{"value":(length*mass*100.0_f64).round()/100.0,"unit":"kg","formula":format!("{length} m × {mass} kg/m"),"status":"derived"},"openaec::derivation":derivation(&[&physical[i]],"Lengte × bronprofielmassa; fysieke ligger eenmaal geteld")}),
            vec![link("quantifies", &format!("/model/{key}"))],
        );
        costs.push(node(&format!("/cost/{key}"),&format!("Staalpost {key}"),json!({"openaec::cost":{"quantity":format!("/quantities/{key}-mass"),"rateEurPerKg":5.0,"totalEur":(length*mass*5.0*100.0_f64).round()/100.0,"status":"example"},"openaec::derivation":derivation(&[&qty],"Illustratief all-in tarief 5 EUR/kg; geen projectbegroting")}),vec![link("costs",&format!("/model/{key}"))]));
        quantities.push(qty);
        calculations.push(node(&format!("/calculations/{key}"),&format!("Broncontrole {key}"),json!({"openaec::calculation":{"status":"source-result","method":if key=="beam"{"Buiging art. 6.2.5"}else{"Knik art. 6.3.3"},"unityCheck":uc,"combination":"1.2"},"openaec::provenance":provenance("source","Pagina 96; geregistreerd bronresultaat, niet herberekend."),"openaec::derivation":derivation(&[&physical[i]],"Bronresultaat gebonden aan gecureerde modelversie")}),vec![link("checks",&format!("/model/{key}"))]));
    }
    for (key, label, value, unit, combination, target) in [
        (
            "reaction",
            "Steunreactie knoop 3",
            33.816,
            "kN",
            "1.2",
            "/analysis/n3",
        ),
        (
            "moment",
            "Moment staaf 2 bij knoop 3",
            -19.499,
            "kNm",
            "1.2",
            "/analysis/m2",
        ),
        (
            "deflection",
            "Verplaatsing knoop 4",
            -3.0,
            "mm",
            "BGT 3",
            "/analysis/n4",
        ),
    ] {
        calculations.push(node(&format!("/results/{key}"),label,json!({"openaec::result":{"value":value,"unit":unit,"status":"source-result","combination":combination},"openaec::provenance":provenance("source","Pagina 94–95; geregistreerd resultaat, niet herberekend.")}),vec![link("reports",target)]));
    }
    put(
        &mut files,
        "berekeningen/hoeveelheden.ifcx",
        doc("urn:openaec:reference:quantities", &common, quantities),
    );
    put(
        &mut files,
        "berekeningen/controles.ifcx",
        doc("urn:openaec:reference:calculations", &common, calculations),
    );
    put(
        &mut files,
        "begroting/staal.ifcx",
        doc("urn:openaec:reference:cost", &common, costs),
    );
    put(
        &mut files,
        "planning/montage.ifcx",
        doc(
            "urn:openaec:reference:planning",
            &common,
            vec![
                node(
                    "/planning/prepare",
                    "Werkvoorbereiding",
                    json!({"openaec::activity":{"start":"2026-10-29","endExclusive":"2026-10-31","status":"example"}}),
                    vec![
                        link("schedules", "/model/beam"),
                        link("schedules", "/model/column"),
                    ],
                ),
                node(
                    "/planning/steel",
                    "Montage entreeframe",
                    json!({"openaec::activity":{"start":"2026-11-02","endExclusive":"2026-11-04","status":"example","predecessor":"/planning/prepare"}}),
                    vec![
                        link("schedules", "/model/beam"),
                        link("schedules", "/model/column"),
                    ],
                ),
            ],
        ),
    );
    let mut drawing = vec![
        json!({"path":"/cad/d1","attributes":{"ifccad::drawing":{"lengthUnit":"mm","profileVersion":"0.1.0","nextEntityId":3,"nextLayerId":1,"nextLayoutId":2,"nextBlockId":1,"nextLinePatternId":1,"nextSymbolSourceId":1,"nextUcsId":1,"nextModelWindowId":1}},"children":{"layer0":"/cad/d1/layer/0","linePattern0":"/cad/d1/linePattern/0","model":"/cad/d1/layout/1"}}),
        json!({"path":"/cad/d1/layout/1","attributes":{"ifccad::layout":{"kind":"Model","tabIndex":0}},"children":{"0":"/cad/d1/e1","1":"/cad/d1/e2"}}),
        json!({"path":"/cad/d1/layer/0","attributes":{"ifccad::layer":{"name":"0","appearance":{"color":{"rgb":[54,54,62]},"linePattern":"/cad/d1/linePattern/0","lineWeight":0.25,"opacity":1}}}}),
        json!({"path":"/cad/d1/linePattern/0","attributes":{"ifccad::linePattern":{"name":"Continuous","pattern":[]}}}),
    ];
    for (i, key, start, end) in [
        (1, "beam", [0, 0, 0], [5200, 0, 0]),
        (2, "column", [5200, -2700, 0], [5200, 0, 0]),
    ] {
        drawing.push(node(&format!("/cad/d1/e{i}"),&format!("Entree {key}"),json!({"ifccad::entity":{"layer":"/cad/d1/layer/0"},"ifccad::geom::lineSegment":{"start":start,"end":end},"openaec::provenance":provenance("derived","Schematische projectie uit bronknopen; geen originele tekening.")}),vec![link("depicts",&format!("/model/{key}"))]));
    }
    put(
        &mut files,
        "tekeningen/entree.ifcx",
        doc(
            "urn:openaec:reference:drawing",
            &["urn:example:ifccad:0.1.0", "urn:openaec:reference:schema"],
            drawing,
        ),
    );
    let mut root = doc(
        "urn:openaec:reference:project",
        &[
            "urn:openaec:reference:sources",
            "urn:openaec:reference:model",
            "urn:openaec:reference:analysis",
            "urn:openaec:reference:quantities",
            "urn:openaec:reference:calculations",
            "urn:openaec:reference:cost",
            "urn:openaec:reference:planning",
            "urn:openaec:reference:drawing",
        ],
        vec![node(
            "/project",
            "OpenAEC · Entree",
            json!({"openaec::project":{"status":"experimental-reference","scope":"Gecureerd entree-raamwerk, geïnspireerd op Beatrixgebouw; geen volledig gebouwmodel.","sourceToDisplay":"Bron (X,Z) mm → viewer (X/1000, Y=0, (Z+2700)/1000) m; Z omhoog."}}),
            vec![],
        )],
    );
    root["data"][0]["children"] = json!({"beam":"/model/beam","column":"/model/column"});
    put(&mut files, "project.ifcx", root);
    seal_files(
        "urn:openaec:reference:entrance",
        "urn:openaec:reference:project",
        files,
    )
}
