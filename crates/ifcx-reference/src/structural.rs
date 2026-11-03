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
    add_source_output(&mut data, elements)?;
    write(files,"analysis/foundation.ifcx","urn:openaec:school:analysis",&[SCHEMA,"urn:openaec:reference:schema","urn:openaec:school:sources"],data);
    Ok(())
}

// Group source stations and solver-local member stations remain separate.
fn add_source_output(data: &mut Vec<Value>, elements: &BTreeMap<String, Value>) -> Result<()> {
    let foundation:Value=serde_json::from_str(include_str!("../data/foundation-source-output.json")).expect("curated source JSON");
    let bindings:Value=serde_json::from_str(include_str!("../data/foundation-bindings.json")).expect("curated binding JSON");
    for group in foundation["groups"].as_array().unwrap() {
        let number=group["beamNumber"].as_u64().unwrap();
        let binding=bindings["groups"].as_array().unwrap().iter().find(|b|b["beamNumber"]==number).unwrap();
        let refs=binding["elementRefs"].as_array().unwrap();
        let path=format!("/structural/foundation-b{number}");
        let report=json!({"version":1,"kind":"foundation-group","source":"/sources/structure","drawing":"/cad/d8","modelRefs":refs,"payload":{"group":group,"binding":binding,"program":foundation["program"],"date":foundation["date"],"material":foundation["material"],"reinforcement":foundation["reinforcement"],"effectiveEMpa":foundation["effectiveEMpa"],"combinations":foundation["combinations"],"torsionFootnotes":foundation["torsionFootnotes"],"notes":foundation["notes"]}});
        if let Some(existing)=data.iter_mut().find(|n|n["path"]==path) {
            existing["attributes"]["openaec::structuralSourceReport"]=report;
        } else {
            let inputs:Vec<_>=refs.iter().map(|id|&elements[id.as_str().unwrap()]).collect();
            let links=refs.iter().map(|id|link("reports",id.as_str().unwrap())).collect();
            data.push(node(&path,&format!("Fundering · balk {number} · bronuitvoer"),json!({"openaec::structuralSourceReport":report,"openaec::provenance":provenance("source-output","/sources/structure","Curated coupled-model output. Context associations do not establish a global or vertical solver registration."),"openaec::derivation":super::super::derivation(&inputs,"Reviewed model context; source output is not recalculated.")}),links));
        }
    }
    let lintels:Value=serde_json::from_str(include_str!("../data/lintel-source-output.json")).expect("curated source JSON");
    for case in lintels["cases"].as_array().unwrap() {
        let refs=case["modelRefs"].as_array().unwrap();
        let inputs:Vec<_>=refs.iter().map(|id|&elements[id.as_str().unwrap()]).collect();
        data.push(node(case["id"].as_str().unwrap(),case["label"].as_str().unwrap(),json!({"openaec::structuralSourceReport":{"version":1,"kind":"lintel-choice","source":"/sources/structure","drawing":"/cad/d8","modelRefs":refs,"payload":case},"openaec::provenance":provenance("source-output","/sources/structure","Source load and supplier-table choice; capacity and unity check have not independently been verified."),"openaec::derivation":super::super::derivation(&inputs,"Source designation/span and existing drawing occurrence; no capacity recalculation.")}),refs.iter().map(|id|link("reports",id.as_str().unwrap())).collect()));
    }
    Ok(())
}
