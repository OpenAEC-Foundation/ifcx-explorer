//! Curated source output, never a solver or an inferred design approval.
use super::*;

pub(super) fn add(files: &mut Files, elements: &BTreeMap<String,Value>) -> Result<()> {
    let report: Value = serde_json::from_str(include_str!("../data/structural-b1.json")).unwrap();
    let beam=report["element"].as_str().unwrap();
    let mut data=vec![];
    for (id,x) in [(1,0.),(2,600.),(3,4200.),(4,7800.),(5,8510.)] {
        let support=report["supports"].as_array().unwrap().iter().find(|s|s["node"]==id.to_string());
        let links=support.map(|s|vec![link("supports",s["element"].as_str().unwrap())]).unwrap_or_default();
        data.push(node(&format!("/analysis/foundation-b1/n{id}"),&format!("Knoop {id}"),json!({"openaec::analysisNode":{"position":[x,0.],"unit":"mm","supportNote":if support.is_some(){"Vertical source spring 50000 kN/m; coupled foundation model"}else{"Member end; coupled foundation model"}}}),links));
    }
    data.push(node("/analysis/foundation-b1","Fundering · balk 1",json!({"openaec::analysisMember":{"start":"/analysis/foundation-b1/n1","end":"/analysis/foundation-b1/n5","lengthMm":8510.,"profile":"400x600 · C20/25"}}),vec![link("analyses",beam)]));
    let mut links=vec![link("reports",beam)];
    let mut inputs=vec![&elements[beam]];
    for support in report["supports"].as_array().unwrap() {
        let id=support["element"].as_str().unwrap();
        links.push(link("reports",id));
        inputs.push(&elements[id]);
    }
    data.push(node("/structural/foundation-b1","Fundering · balk 1 · bronuitvoer",json!({"openaec::structuralReport":report,"openaec::provenance":provenance("source-output","/sources/structure","Selected technical source output. Local XY support correspondence; member extent differs. No global approval or reanalysis."),"openaec::derivation":super::super::derivation(&inputs,"Source-report correspondence to physical beam and three pile geometries; source output is not recalculated.")}),links));
    write(files,"analysis/foundation-b1.ifcx","urn:openaec:school:analysis",&[SCHEMA,"urn:openaec:reference:schema","urn:openaec:school:sources"],data);
    Ok(())
}
