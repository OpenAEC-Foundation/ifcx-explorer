//! Read loose IFCX documents once and reuse them when the layer order changes.
#![forbid(unsafe_code)]

use ifcx_core::{compose, parser, IfcxDocument};
use std::rc::Rc;
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub struct Source(Rc<IfcxDocument>);

#[wasm_bindgen]
impl Source {
    #[wasm_bindgen(constructor)]
    pub fn new(text: &str) -> Result<Source, JsError> {
        let doc = parser::from_str(text.trim_start_matches('\u{feff}'))
            .map_err(|e| JsError::new(&format!("IFCX format: {e}")))?;
        if doc.data.len() > 100_000 || doc.imports.len() > 1_000 {
            return Err(JsError::new("limit"));
        }
        if doc.data.iter().any(|entry| entry.path.trim().is_empty()) {
            return Err(JsError::new("node"));
        }
        if doc.imports.iter().any(|import| import.uri.is_empty()) {
            return Err(JsError::new("format"));
        }
        Ok(Source(Rc::new(doc)))
    }
}

#[wasm_bindgen]
#[derive(Default)]
pub struct Stack(Vec<Rc<IfcxDocument>>);

#[wasm_bindgen]
impl Stack {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Stack {
        Self::default()
    }

    pub fn push(&mut self, source: &Source) {
        self.0.push(Rc::clone(&source.0));
    }

    pub fn compose(&self) -> Result<String, JsError> {
        let inputs = self.0.iter().map(Rc::as_ref).collect::<Vec<_>>();
        Ok(serde_json::to_string(&compose::compose(&inputs))?)
    }
}
