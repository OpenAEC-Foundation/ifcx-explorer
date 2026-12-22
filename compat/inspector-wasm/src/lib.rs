//! Experimental browser bridge for loose IFCX layers. No package or Studio code.
#![forbid(unsafe_code)]

use ifcx_core::{compose, parser};
use wasm_bindgen::prelude::*;

/// Read the original documents in layer order and return the effective entries.
/// The caller keeps the source entries for provenance and ordered inheritance.
#[wasm_bindgen(js_name = composeLayers)]
pub fn compose_layers(layers: Vec<String>) -> Result<String, JsError> {
    let docs = layers
        .iter()
        .enumerate()
        .map(|(index, text)| {
            parser::from_str(text.trim_start_matches('\u{feff}'))
                .map_err(|e| JsError::new(&format!("Layer {}: {e}", index + 1)))
        })
        .collect::<Result<Vec<_>, _>>()?;
    let inputs = docs.iter().collect::<Vec<_>>();
    Ok(serde_json::to_string(&compose::compose(&inputs))?)
}
