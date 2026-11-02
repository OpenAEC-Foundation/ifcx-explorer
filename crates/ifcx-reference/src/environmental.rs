//! Curated building-physics output; no recalculation or geometric window inference.
use super::*;
pub(super) fn add(files: &mut Files, elements: &BTreeMap<String,Value>) -> Result<()> {
 let curated:Value=serde_json::from_str(include_str!("../data/environmental.json")).unwrap();
 let mut data=vec![node("/environmental/ventilation-balance","Ventilatie · bronbalans",json!({"openaec::ventilationBalance":curated["balance"]}),vec![])];
 for report in curated["reports"].as_array().unwrap() {
  let kind=report["kind"].as_str().unwrap();let number=report["sourceNumber"].as_str().unwrap();
  let floor=if report["storey"]=="/storeys/ground" {"ground"} else {"first"};
  let mut links=vec![];
  if let Some(room)=report["room"].as_str() {
   assert!(elements[room]["attributes"]["openaec::space"].is_object());
   links.push(link("reports",room));
  }
  data.push(node(&format!("/environmental/{kind}/{floor}/{}",number.replace(',',".")),&format!("{number} · {} · {kind}",report["sourceName"].as_str().unwrap()),json!({"openaec::environmentalReport":report,"openaec::provenance":provenance("source-output","/sources/building-physics","ABB-21 technical source output. Room identity correspondence is separate from calculation applicability; no reanalysis or inferred window/object boundaries.")}),links));
 }
 write(files,"analysis/building-physics.ifcx","urn:openaec:school:building-physics",&[SCHEMA,"urn:openaec:reference:schema","urn:openaec:school:sources"],data);
 Ok(())
}
#[cfg(test)]
mod tests {
 use super::*;
 #[test]
 fn preserves_source_records_and_explicit_room_correspondence() {
  let files=super::super::super::building_files().unwrap();
  let d:Value=serde_json::from_slice(&files["analysis/building-physics.ifcx"]).unwrap();
  let reports:Vec<_>=d["data"].as_array().unwrap().iter().filter(|n|n["attributes"]["openaec::environmentalReport"].is_object()).collect();
  assert_eq!(reports.len(),34);
  assert_eq!(reports.iter().filter(|n|n["attributes"]["openaec::environmentalReport"]["kind"]=="daylight").count(),11);
  assert_eq!(reports.iter().filter(|n|n["attributes"]["openaec::environmentalReport"]["room"].is_null()).count(),4);
  let plaza=reports.iter().find(|n|n["path"]=="/environmental/daylight/first/1.16").unwrap();
  assert_eq!(plaza["attributes"]["openaec::environmentalReport"]["areaM2"],30.15);
  assert_eq!(plaza["attributes"]["openaec::links"][0]["target"],"/spaces/1.16");
  assert!(!String::from_utf8(files["analysis/building-physics.ifcx"].clone()).unwrap().contains("C:\\Users"));
  ifcx_project::load_files(files).unwrap();
 }
}
