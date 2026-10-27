use std::{env, fs};
fn main() -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
    let args: Vec<_> = env::args().collect();
    if args.len() != 3 {
        return Err("Usage: bp21-native-import <private-plan.json> <native.ifcx>".into());
    }
    let document: opencaddocument::Document = serde_json::from_slice(&fs::read(&args[1])?)?;
    let mut outcome = opencaddocument::Ifcx.export_ifccad(&document)?;
    outcome.drawing.header.id = "urn:openaec:school:drawing:ground".into();
    outcome.drawing.header.author = "OpenAEC Foundation".into();
    outcome.drawing.header.timestamp = "2026-10-27T00:00:00Z".into();
    let encoded = ifccad::encode_ifccad_document(&outcome.drawing)?;
    fs::write(&args[2], encoded.bytes())?;
    let mappings: Vec<_> = outcome
        .entity_ids
        .iter()
        .map(|(h, id)| serde_json::json!({"path":format!("/cad/d1/e{id}"),"handle":h.value()}))
        .collect();
    let diagnostics: Vec<_> = outcome
        .losses
        .iter()
        .map(|l| serde_json::json!({"handle":l.handle.map(|h|h.value()),"message":l.message}))
        .collect();
    fs::write(
        format!("{}.map.json", args[2]),
        serde_json::to_vec(&serde_json::json!({"mappings":mappings,"diagnostics":diagnostics}))?,
    )?;
    println!(
        "Native Document export: {} mappings, {} diagnostics",
        mappings.len(),
        diagnostics.len()
    );
    Ok(())
}
