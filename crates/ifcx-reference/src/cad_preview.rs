//! Qualified derived DXF cache. Native IFCX context remains authoritative.
use base64::{engine::general_purpose::STANDARD, Engine};
use ifcx_project::{Files, ProjectError, Result};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::io::Cursor;
fn error(e: impl std::fmt::Display) -> ProjectError {
    ProjectError::new("CAD_PREVIEW", e.to_string())
}
pub(super) fn add(files: &mut Files) -> Result<()> {
    // The other five sheets retain their lightweight cut viewer in this slice.
    let bytes = &files["drawings/ground.ifcx"];
    let native = ifccad::load_ifccad_bytes(bytes, Default::default())
        .map_err(error)?
        .into_document();
    let converted = ifccad_convert::ifccad_document_to_cad_document(&native, Default::default())
        .map_err(error)?;
    let dxf = opencadcodec::DxfWriter::new(converted.document())
        .write_to_vec()
        .map_err(error)?;
    let actual = opencadcodec::DxfReader::from_reader(Cursor::new(dxf.clone()))
        .map_err(error)?
        .read()
        .map_err(error)?;
    let mut mappings = vec![];
    let source: Value = serde_json::from_slice(bytes).unwrap();
    let paper: std::collections::BTreeSet<String> = source["data"]
        .as_array()
        .unwrap()
        .iter()
        .filter(|n| n["attributes"]["ifccad::layout"]["kind"] == "Paper")
        .flat_map(|n| {
            n["children"]
                .as_object()
                .unwrap()
                .values()
                .filter_map(|v| v.as_str().map(str::to_string))
        })
        .collect();
    for (id, handle) in converted.mappings().entities.iter() {
        let entity = actual.get_entity(handle).ok_or_else(|| {
            error(format!(
                "Written entity {id}/{handle:?} missing in DXF readback"
            ))
        })?;
        let before = converted
            .document()
            .get_entity(handle)
            .ok_or_else(|| error("Converter mapping missing"))?;
        if std::mem::discriminant(entity) != std::mem::discriminant(before) {
            return Err(error("Written entity type changed"));
        }
        let path = format!("/cad/d1/e{id}");
        let in_model = actual
            .model_space_entities()
            .any(|e| e.common().handle == handle);
        if in_model == paper.contains(&path)
            || entity.common().owner_handle != before.common().owner_handle
        {
            return Err(error("Written entity layout/owner changed"));
        }
        mappings.push(json!({"entity":path,"handle":format!("{:X}",handle.value()),"layout":if paper.contains(&path){"BG-01"}else{"Model"}}));
    }
    let mut document: Value = serde_json::from_slice(bytes).unwrap();
    let count = document["data"]
        .as_array()
        .unwrap()
        .iter()
        .filter(|n| n["attributes"].get("ifccad::entity").is_some())
        .count();
    if mappings.len() != count {
        return Err(error("Incomplete entity map"));
    }
    let diagnostics: Vec<_> = converted
        .diagnostics()
        .iter()
        .map(|d| format!("{d:?}"))
        .collect();
    document["data"][0]["attributes"]["openaec::cadPreview"] = json!({"format":"DXF","lengthUnit":"mm","encoding":"base64","sha256":format!("{:x}",Sha256::digest(&dxf)),"data":STANDARD.encode(dxf),"mappings":mappings,"converter":"ifccad-convert@2c7a456 + published polyline width codec patch","diagnostics":diagnostics,"status":"written-dxf-readback-identity-checked","scope":"CAD projection only; source IFCX links retained separately. Editing this cache does not edit IFCX."});
    let inputs: Vec<_> = document["data"]
        .as_array()
        .unwrap()
        .iter()
        .skip(1)
        .collect();
    let dependency=super::super::derivation(&inputs,"ifccad-convert@2c7a456: checked DXF preview; regenerate after native drawing or upstream model changes");
    document["data"][0]["attributes"]["openaec::derivation"] = dependency;
    files.insert(
        "drawings/ground.ifcx".into(),
        serde_json::to_vec(&document).unwrap(),
    );
    Ok(())
}
