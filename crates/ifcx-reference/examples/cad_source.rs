//! Local authoring helper; its intermediate CAD snapshot is private, not a package artifact.
use std::{env, fs};
fn main() -> Result<(), Box<dyn std::error::Error>> {
    let args: Vec<_> = env::args().collect();
    match args.get(1).map(String::as_str) {
        Some("inspect") if args.len()==4 => {
            let mut reader=opencadcodec::DwgReader::from_file(&args[2])?;
            let document=reader.read()?;
            fs::write(&args[3],serde_json::to_vec(&document)?)?;
        }
        Some("convert") if args.len()==4 => {
            let document:opencadcodec::CadDocument=serde_json::from_slice(&fs::read(&args[2])?)?;
            let options=ifccad_convert::CadToIfccadOptions {
                geometry_tolerance:ifccad_convert::IfccadGeometryTolerance::drawing_units(1e-5)?,
                hatch_join_tolerance:ifccad::geometry_kernel::hatch::HatchJoinToleranceRequest::Millimetres {value:0.25,coordinate_fallback:None},
                ..Default::default()
            };
            let converted=ifccad_convert::cad_document_to_ifccad_document(&document,
                ifccad_convert::IfccadTargetMetadata {drawing_id:1,header:ifccad::IfccadHeader {
                    id:"urn:openaec:school:drawing:ground".into(),data_version:"0.1.0".into(),author:"OpenAEC Foundation".into(),timestamp:"2026-10-27T00:00:00Z".into()
                }},options)?;
            let encoded=ifccad::encode_ifccad_document(converted.document())?;
            fs::write(&args[3],encoded.bytes())?;
            let mappings:Vec<_>=converted.mappings().entities.iter().map(|(id,h)|serde_json::json!({"path":format!("/cad/d1/e{id}"),"handle":h.value()})).collect();
            let diagnostics:Vec<_>=converted.diagnostics().iter().map(|d|format!("{d:?}")).collect();
            fs::write(format!("{}.map.json",args[3]),serde_json::to_vec(&serde_json::json!({"mappings":mappings,"diagnostics":diagnostics}))?)?;
            println!("Encoded native IFCX, {} mappings, {} diagnostics",mappings.len(),diagnostics.len());
        }
        _=>return Err("Usage: cad_source inspect <private.dwg> <private.json> | convert <curated-private.json> <native.ifcx>".into())
    }
    Ok(())
}
