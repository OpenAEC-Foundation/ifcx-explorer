//! Explicit derived spatial associations, never exclusive containment or a room-volume solver.
use super::*;
use sha2::{Digest,Sha256};
fn check_sources(curated:&Value) -> Result<()> {
 let inputs=[("buildingSeedSha256",include_bytes!("../data/building.json.gz").as_slice()),("bp21",include_bytes!("../data/demo/bp21.ifcx.gz").as_slice()),("bp22",include_bytes!("../data/demo/bp22.ifcx.gz").as_slice())];
 for (key,bytes) in inputs {
  let expected=if key=="buildingSeedSha256" { &curated[key] } else { &curated["drawingSeedSha256"][key] };
  if expected.as_str()!=Some(format!("{:x}",Sha256::digest(bytes)).as_str()) {
   return Err(ProjectError::new("SPACE_CONTEXT_SOURCE_REVISION","Room context source changed; rerun and review spatial curation before generation"));
  }
 }
 Ok(())
}
pub(super) fn add(files:&mut Files,elements:&BTreeMap<String,Value>) -> Result<()> {
 let curated:Value=serde_json::from_str(include_str!("../data/room-contexts.json")).unwrap();check_sources(&curated)?;
 let mut data=vec![];
 for (floor,registration) in curated["registrations"].as_object().unwrap() {
  data.push(node(&format!("/space-registration/{floor}"),&format!("Room-label registration · {floor}"),json!({"openaec::spaceRegistration":registration}),vec![]));
 }
 // A partition depends on barriers and neighboring labels, including objects not in a room's local association list.
 let mut annotations=Vec::new();
 let wanted:Vec<&str>=curated["contexts"].as_array().unwrap().iter().map(|c|c["annotation"].as_str().unwrap()).collect();
 for name in ["drawings/ground.ifcx","drawings/first.ifcx"] {
  let drawing:Value=serde_json::from_slice(&files[name]).unwrap();
  annotations.extend(drawing["data"].as_array().unwrap().iter().filter(|n|wanted.contains(&n["path"].as_str().unwrap())).cloned());
 }
 let registrations=data.clone();
 let mut dependencies:Vec<&Value>=elements.values().collect();dependencies.extend(annotations.iter());dependencies.extend(registrations.iter());
 let proof=super::super::derivation(&dependencies,"Conservative full source-model, source-room-label and registration closure for the shared floor display partition. Not a measured room boundary or quantity.");
 data.push(node("/space-context/display-partition","Ruimtemarkeringen · bronafhankelijkheden",json!({"openaec::annotation":{"kind":"room-display-partition","status":"derived-display-region"},"openaec::provenance":provenance("derived-display-region","/sources/building-ifc","Full source geometry and room/label/registration dependencies; recompute the display partition after any source change."),"openaec::derivation":proof}),vec![]));
 for context in curated["contexts"].as_array().unwrap() {
  let room=context["room"].as_str().unwrap();
  let mut inputs=vec![elements.get(room).ok_or_else(||ProjectError::new("SPACE_CONTEXT_SOURCE_REVISION",format!("Missing room {room}")))?];
  let mut links=vec![link("contextFor",room)];
  if context.get("displayRegion").is_some(){links.push(link("usesPartition","/space-context/display-partition"));}
  for member in context["members"].as_array().unwrap() {
   let id=member["element"].as_str().unwrap();inputs.push(elements.get(id).ok_or_else(||ProjectError::new("SPACE_CONTEXT_SOURCE_REVISION",format!("Missing linked member {id}")))?);links.push(link("associates",id));
  }
  data.push(node(&format!("/space-context/{}",room.rsplit('/').next().unwrap()),&format!("Ruimte {} · afgeleide bouwdeelkoppelingen",room.rsplit('/').next().unwrap()),json!({"openaec::spaceContext":context,"openaec::provenance":provenance("derived-spatial-context","/sources/plans","Registered source room-number label and nearby source geometry. Indicative association; may include adjoining context through openings; shared elements are not exclusively contained. No exact room boundaries or automatic calculation approval."),"openaec::derivation":super::super::derivation(&inputs,"Reviewed source-label registration and deterministic local spatial-context association; not exclusive containment.")}),links));
 }
 write(files,"models/space-context.ifcx","urn:openaec:school:space-context",&[SCHEMA,"urn:openaec:reference:schema","urn:openaec:school:sources"],data);
 Ok(())
}
#[cfg(test)]
mod tests {
 use super::*;
 #[test]
 fn source_changes_require_explicit_room_recuration() {
  let mut v:Value=serde_json::from_str(include_str!("../data/room-contexts.json")).unwrap();check_sources(&v).unwrap();
  v["drawingSeedSha256"]["bp22"]=json!("changed");assert_eq!(check_sources(&v).unwrap_err().code,"SPACE_CONTEXT_SOURCE_REVISION");
 }
 #[test]
 fn all_room_contexts_keep_shared_real_members_without_fake_room_meshes() {
  let files=super::super::super::building_files().unwrap();let p=ifcx_project::load_files(files).unwrap();
  let contexts:Vec<_>=p.nodes.values().filter_map(|n|n.attributes.get("openaec::spaceContext")).collect();assert_eq!(contexts.len(),37);
  let mut counts=BTreeMap::new();for c in contexts {
   assert_eq!(c["status"],"derived-spatial-context");let room=&p.nodes[c["room"].as_str().unwrap()];assert!(!room.attributes.contains_key("usd::usdgeom::mesh"));
   for member in c["members"].as_array().unwrap(){let id=member["element"].as_str().unwrap();assert!(p.nodes[id].attributes.contains_key("openaec::reference::elementRole"));*counts.entry(id.to_owned()).or_insert(0)+=1;}
  }
  assert!(counts.values().any(|n|*n>1));
  let proof=&p.nodes["/space-context/display-partition"].attributes["openaec::derivation"]["inputs"];
  assert!(proof.as_array().unwrap().len()>=2924);
  assert!(proof.as_array().unwrap().iter().any(|v|v["target"]=="/elements/cce628fb2bde556c828aaec7b85b9e25"));
  assert!(proof.as_array().unwrap().iter().any(|v|v["target"]=="/cad/d1/e15483"));
 }
}
