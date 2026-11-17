use ifcx_project::load_files;
use ifcx_reference::building_files;

#[test]
fn foundation_report_replaces_the_retired_entrance_and_keeps_source_output() {
    let p = load_files(building_files().unwrap()).unwrap();
    let n = &p.nodes["/structural/foundation-b1"];
    let r = &n.attributes["openaec::structuralReport"];
    assert_eq!(r["program"], "XFEM4U 2024.3.02");
    assert_eq!(r["status"], "source-output");
    assert_eq!(r["lengthMm"], 8510.0);
    assert_eq!(r["modelExtentMm"], 9010.0);
    assert_eq!(r["bending"][1]["medKnM"], -104.1);
    assert_eq!(r["bending"][1]["mrdKnM"], -129.5);
    assert_eq!(r["loads"][0]["valueKnM"], -5.886);
    assert_eq!(r["supports"][1]["reactionsKn"][1], 352.828);
    assert!(!p.nodes.contains_key("/analysis/m1"));
    assert!(!p.nodes.contains_key("/calculations/beam"));
    assert!(!p.nodes.contains_key("/results/beam-moment"));
    assert!(p.nodes.values().all(|n|n.attributes.get("openaec::calculation").is_none()));
    assert_eq!(p.nodes.values().filter(|n|n.attributes.contains_key("openaec::reference::elementRole")).count(),2848);
    assert!(p.warnings.is_empty(), "{:?}", p.warnings);
}

#[test]
fn foundation_support_positions_match_original_pile_geometry() {
    let p = load_files(building_files().unwrap()).unwrap();
    let r = &p.nodes["/structural/foundation-b1"].attributes["openaec::structuralReport"];
    for support in r["supports"].as_array().unwrap() {
        let pile = &p.nodes[support["element"].as_str().unwrap()];
        let b = &pile.attributes["openaec::bounds"];
        let x=(b[0][0].as_f64().unwrap()+b[1][0].as_f64().unwrap())/2.;
        let y=(b[0][1].as_f64().unwrap()+b[1][1].as_f64().unwrap())/2.;
        assert!((x-0.670).abs()<0.000001);
        assert!((y-(-41.230+support["xMm"].as_f64().unwrap()/1000.)).abs()<0.000001);
        assert_eq!(support["springKnM"],50000.0);
    }
    assert!(p.links.iter().any(|l|l.relation=="reports" && l.source=="/structural/foundation-b1" && l.target==r["element"].as_str().unwrap()));
}

#[test]
fn additional_beams_keep_source_identity_and_piecewise_loading() {
 let p=load_files(building_files().unwrap()).unwrap();
 for (number,member,length,extent,med) in [(14,16,19580.,19610.,-149.7),(16,18,11565.,11290.,-107.9),(19,21,11565.,11690.,-158.1)] {
  let report=&p.nodes[&format!("/structural/foundation-b{number}")].attributes["openaec::structuralReport"];
  assert_eq!(report["sourceMemberNumber"],member);assert_eq!(report["lengthMm"],length);assert_eq!(report["modelExtentMm"],extent);
  assert!(report["bending"].as_array().unwrap().iter().any(|v|v["medKnM"]==med));
  for s in report["supports"].as_array().unwrap(){
   let b=&p.nodes[s["element"].as_str().unwrap()].attributes["openaec::bounds"];
   for i in 0..2 {let centre=(b[0][i].as_f64().unwrap()+b[1][i].as_f64().unwrap())/2.;let expected=report["mapping"]["originM"][i].as_f64().unwrap()+report["mapping"]["axis"][i].as_f64().unwrap()*s["xMm"].as_f64().unwrap()/1000.;assert!((centre-expected).abs()<1e-6);}
  }
 }
 let report=&p.nodes["/structural/foundation-b19"].attributes["openaec::structuralReport"];
 assert_eq!(report["loads"].as_array().unwrap().len(),5);
 assert_eq!(report["loads"][2]["offsetMm"],8565.);
 assert_eq!(report["loads"][2]["valueKnM"],-33.7);
 assert_eq!(p.nodes.values().filter(|n|n.attributes.contains_key("openaec::structuralReport")).count(),4);
}
