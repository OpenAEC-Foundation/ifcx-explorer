#![cfg(feature = "ifcx")]
use opencaddocument::{entities::Line, types::Vector3, Document, Format, Ifcx};

#[test]
fn typed_mapping_matches_file_mapping_and_reports_real_entity_handles() {
    let mut source = Document::new();
    let handle = source
        .add_entity(opencaddocument::EntityType::Line(Line::from_points(
            Vector3::new(1.0, 2.0, 0.0),
            Vector3::new(4.0, 5.0, 0.0),
        )))
        .unwrap();
    let native = Ifcx.export_ifccad(&source).unwrap();
    let id = native.entity_ids[&handle];
    let imported = Ifcx.import_ifccad(&native.drawing).unwrap();
    assert!(imported
        .document
        .get_entity(imported.entity_handles[&id])
        .is_some());
    let (bytes, _) = Ifcx.write(&source).unwrap();
    let (file, _) = Ifcx.read(&bytes).unwrap();
    assert_eq!(file, imported.document);
    let encoded = ifccad::encode_ifccad_document(&native.drawing).unwrap();
    ifccad::load_ifccad_bytes(encoded.bytes(), Default::default()).unwrap();
}

#[test]
fn typed_import_rejects_invalid_native_model_before_mapping() {
    let mut native = Ifcx.export_ifccad(&Document::new()).unwrap().drawing;
    native.length_unit = "invalid".into();
    assert!(Ifcx.import_ifccad(&native).is_err());
}
