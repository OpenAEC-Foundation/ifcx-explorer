fn main() {
    let path = std::env::args().nth(1).expect("Pass the drawing .ifcx path");
    let bytes = std::fs::read(path).expect("Read drawing");
    let loaded = ifccad::load_ifccad_bytes(&bytes, Default::default()).expect("IFCCAD read");
    let (source, document) = loaded.into_parts();
    let expected:usize=std::env::args().nth(2).map(|s|s.parse().expect("Expected entity count")).unwrap_or(2);
    assert_eq!(document.model.entities.len(), expected);
    assert_eq!(source.source_bytes(), bytes.as_slice());
    println!("IFCCAD: {expected} entities and complete original source bytes preserved");
}
