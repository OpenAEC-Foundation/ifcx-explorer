use ifcx_project::{encode_zip, load_files, load_zip, read_directory};
use std::{env, fs, path::Path, process};
fn run() -> Result<(), Box<dyn std::error::Error>> {
    let args: Vec<String> = env::args().collect();
    match args.get(1).map(String::as_str){
        Some("generate" | "generate-building") if args.len()==3=>{
            let root=Path::new(&args[2]);if root.exists(){return Err("Destination already exists; choose a new directory".into());}
            let files=ifcx_reference::building_files()?;load_files(files.clone())?;fs::create_dir_all(root)?;
            for (relative,bytes) in files{let path=root.join(relative);fs::create_dir_all(path.parent().unwrap())?;fs::write(path,bytes)?;}println!("Generated {}",root.display());
        }
        Some("package") if args.len()==4=>{
            let bytes=encode_zip(&read_directory(Path::new(&args[2]))?)?;use std::io::Write;
            fs::OpenOptions::new().write(true).create_new(true).open(&args[3])?.write_all(&bytes)?;println!("Packaged {} bytes",bytes.len());
        }
        Some("validate") if args.len()==3=>{
            let path=Path::new(&args[2]);let p=if path.is_dir(){load_files(read_directory(path)?)?}else{load_zip(&fs::read(path)?)?};
            println!("{}: {} documents, {} nodes, {} links, {} warnings",p.manifest.project_id,p.documents.len(),p.nodes.len(),p.links.len(),p.warnings.len());for w in p.warnings{println!("{}: {} ({})",w.code,w.message,w.node.unwrap_or_default());}
        }
        _=>return Err("Usage: ifcx-reference generate|generate-building <new-directory> | package <directory> <new-zip> | validate <directory-or-zip>".into())
    }
    Ok(())
}
fn main() {
    if let Err(e) = run() {
        eprintln!("{e}");
        process::exit(1);
    }
}
