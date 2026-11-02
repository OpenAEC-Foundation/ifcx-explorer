//! Curated source output, never a solver or an inferred design approval.
use super::*;

pub(super) fn add(files: &mut Files, elements: &BTreeMap<String,Value>) -> Result<()> {
    let mut data=vec![];
    for source in [include_str!("../data/structural-b1.json"),include_str!("../data/structural-b14.json"),include_str!("../data/structural-b16.json"),include_str!("../data/structural-b19.json")] {
        let report: Value = serde_json::from_str(source).unwrap();
        let beam=report["element"].as_str().unwrap();
        let number=report["beamNumber"].as_u64().unwrap();
        let member=report["member"].as_str().unwrap();
        let nodes=report["displacements"].as_array().unwrap();
        for n in nodes {
            let id=n["node"].as_str().unwrap();let x=n["xMm"].as_f64().unwrap();
            let support=report["supports"].as_array().unwrap().iter().find(|s|s["node"]==id);
            let links=support.map(|s|vec![link("supports",s["element"].as_str().unwrap())]).unwrap_or_default();
            let note=support.map(|s|format!("Vertical source spring {} kN/m; coupled foundation model",s["springKnM"])).unwrap_or_else(||"Source node in coupled foundation model".into());
            data.push(node(&format!("{member}/n{id}"),&format!("Knoop {id}"),json!({"openaec::analysisNode":{"position":[x,0.],"unit":"mm","supportNote":note}}),links));
        }
        data.push(node(member,&format!("Fundering · balk {number}"),json!({"openaec::analysisMember":{"start":format!("{member}/n{}",nodes.first().unwrap()["node"].as_str().unwrap()),"end":format!("{member}/n{}",nodes.last().unwrap()["node"].as_str().unwrap()),"lengthMm":report["lengthMm"],"profile":format!("{}x{} · {}",report["widthMm"],report["heightMm"],report["material"].as_str().unwrap())}}),vec![link("analyses",beam)]));
        let mut links=vec![link("reports",beam)];
        let mut inputs=vec![&elements[beam]];
        for support in report["supports"].as_array().unwrap() {
            let id=support["element"].as_str().unwrap();links.push(link("reports",id));inputs.push(&elements[id]);
        }
        data.push(node(&format!("/structural/foundation-b{number}"),&format!("Fundering · balk {number} · bronuitvoer"),json!({"openaec::structuralReport":report,"openaec::provenance":provenance("source-output","/sources/structure","Selected technical source output. Per-member local XY support correspondence, not a site-wide or vertical registration. Member extent differs; no global approval or reanalysis."),"openaec::derivation":super::super::derivation(&inputs,"Source-report correspondence to physical beam and pile geometries; source output is not recalculated.")}),links));
    }
    write(files,"analysis/foundation.ifcx","urn:openaec:school:analysis",&[SCHEMA,"urn:openaec:reference:schema","urn:openaec:school:sources"],data);
    Ok(())
}
