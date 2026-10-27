# Volledig IFCX-referentiegebouw Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans inline; one fresh read-only review at the end. Do not delegate implementer tasks.

**Goal:** Breid het bestaande verbonden entreevoorbeeld uit tot het complete beschikbare gebouwmodel met ruimten, tekeningen, installaties, fundering, ondergrond, hoeveelheden, begroting, planning en berekeningsvoorbeelden, zichtbaar in de bestaande viewer.

**Architecture:** Een lokale IFC/PDF/GEF-curatie voedt een reproduceerbare, geschoonde invoerset; de openbare Rust-generator heeft de privébestanden niet nodig. Een afzonderlijk gebouwprofiel gebruikt dezelfde pakketloader en maakt domeindocumenten met stabiele identiteiten. De viewer ondersteunt beide voorbeelden en schaalt van twee naar duizenden onderdelen, met gebouwstructuur, filters en snede.

**Tech Stack:** Bestaande Rust/serde/ZIP/WASM en TypeScript/Three.js. Lokale import met gepinde IfcOpenShell 0.9.0.post1 en pypdf; gecomprimeerde JSON voor gecureerde generatorinvoer.

**Spec:** `docs/superpowers/specs/2026-10-26-openaec-ifcx-reference-design.md`, door de gebruiker goedgekeurd basisontwerp; op 27 oktober expliciet opdracht om uit te breiden tot volledig gebouw.

## Global Constraints

- Model centraal, meerdere offline IFCX-documenten, Blueprint-thema's behouden.
- Originele IFC/DWG/PDF/GEF, volledige tekstextracties, persoonsgegevens en lokale vertaalsleutels blijven buiten Git.
- Openbaar reproduceerbaar uit gecureerde gegevens; iedere aanvulling onderscheidt bron, afleiding en voorbeeld.
- Geometrie komt uit de bron, inclusief bestaande bouw en installaties voor zover aanwezig. Ontbrekende vorm of betekenis wordt gerapporteerd, niet stil verzonnen.
- 2.848 bron-IfcElement-objecten exclusief 321 openingen; vier bronniveaus op 0 / 3,32 / 6,90 / 8,75 m. Inventaris behoudt ook samenstellingen zonder eigen vorm. Ruimten ontbreken in IFC en worden als bronregister uit plattegronden toegevoegd; geen fictieve exacte ruimtevolumes.
- Entreevoorbeeld blijft zelfstandig beschikbaar; bronberekeningen worden niet zonder objectmatch op andere geometrie toegepast.
- Pakketgrenzen, vreemde gegevens, veilige viewerprojectie en bestaande regressies blijven gelden.
- Geen push, merge of publicatie; doorgaan in bestaande schone beheerde werkmap.

## Review Focus

- Volledige inventaris: elk bronobject is opgenomen of met reden uitgesloten, zonder dubbele hoeveelheid voor samenstelling plus kinderen.
- Geen broncontacten, oorspronkelijke documenten of onbegrensde vrije IFC-velden in de generatorinvoer.
- Eenheden, plaatsingen, verdiepingstoewijzing en 2D-snedes hebben dezelfde coördinatenbasis; ontbrekende ruimtegrenzen blijven herkenbaar ontbrekend.
- Hoeveelheden en begrotingsregels tellen dezelfde fysieke objecten eenmaal en onderscheiden geldige gesloten volumes van tel-/oppervlaktematen.
- Een groot of fout pakket vervangt geen geldig project door een leeg resultaat; interactie/filtering blijft bruikbaar met duizenden onderdelen.

### Task 1: Broncuratie en onafhankelijke invoerset

**Files:** `tools/building_import/{requirements.txt,curate.py,test_curate.py}`, `crates/ifcx-reference/data/building.json.gz`, `docs/reference/building-sources.md`.
**Interfaces:** publieke seed bevat metadata, niveaus, elementen, typen, materiaalopbouwen, systemen, relaties/openingen, ruimteregister, sonderingen, palengroepen en bron-/dekkingsregister. Geometrie is getrianguleerd, in meters, in één vastgelegde wereldbasis. Stabiele ID's zijn afgeleid zonder oorspronkelijke GUID's te publiceren.

- [x] RED: stabiele identiteit, technische veldallowlist zonder contacten, gesloten kubusvolume 1 m³ en open mesh zonder verzonnen volume, ruimte-extractie en GEF-eenheden.
- [x] GREEN: lokale import met IfcOpenShell-iterator, gecureerde semantiek, expliciete uitvalregistratie en vaste uitvoerbytes.
- [x] Controleer 2.848-elementinventaris, vier bronhoogten, 37 gevonden ruimterecords, 36 geplande palen en zes sonderingen tegen bron. Leg ruimtelijke/geotechnische onzekerheden vast.

### Task 2: Gebouwprofiel en reproduceerbaar projectpakket

**Files:** `crates/ifcx-reference/src/{lib.rs,building.rs,main.rs}`, `crates/ifcx-reference/tests/building.rs`, `crates/ifcx-project/src/package.rs`, `examples/reference-school/`.
**Interfaces:** `building_files() -> Result<Files>`; CLI `generate-building <new-directory>`. Nieuw geregistreerd profiel `openaec-building:0.1`; gedeelde manifest-/import-/verwijzingscontrole blijft hetzelfde.

- [x] RED: volledige objectdekking, stabiele niveaus/typen/materialen/openingen/systemen, bronruimten, ontbrekende/uitgevallen geometrie met reden, zes sonderingen en 36 palen.
- [x] GREEN: modulebestanden, eigen schemasemantiek met veldtypen/eenheden/status, bronregister en dekkingsregister. Geen onjuiste fysieke match met het eerdere entree-rekenmodel.
- [x] Test deterministische generatie, map/ZIP-equivalentie en nul ontbrekende verwijzingen; documenteer aantoonbaar aanwezige en afwezige inhoud.

### Task 3: Verbonden gebouwdisciplines

**Files:** `crates/ifcx-reference/src/building_domains.rs`, `crates/ifcx-reference/tests/building.rs` en gecureerde invoer waar nodig.
**Interfaces:** bron-/afgeleide hoeveelheden, voorbeeldkosten en -planning, IFCCAD-plattegronden/doorsneden, constructieve/geotechnische gegevens verwijzen naar dezelfde element-/niveau-/systeemidentiteiten.

- [x] RED: onafhankelijke hoeveelheden en totalen, geen dubbelgetelde samenstellingen, geselecteerde onderdelen bereiken tekening/kosten/planning/bron, datumafhankelijkheden en getypeerde palen-/sonderingsrelaties.
- [x] GREEN: gekoppelde IFCCAD-snedes uit de bronvormen, ruimtestaten, montage-/werkpakketten, voorbeeldbegroting met eenheden, bronberekeningsdossier en expliciete illustratieve berekeningen zonder fictieve normgoedkeuring.
- [x] Valideer IFCCAD waar ondersteund; rapporteer viewer-/readergrenzen zonder volledige CAD-compatibiliteit te claimen.

### Task 4: Viewer voor volledig gebouw

**Files:** `viewer/src/{main.ts,project.ts,scene.ts,building.ts,building.css}`, `viewer/tests/*`, `viewer/scripts/prepare.mjs`.
**Interfaces:** gebouw- én entreevoorbeeld kunnen worden geladen. Ruimtelijke boom, zoek-/klasse-/niveaufilters, snede, selectie/isoleren, tekenbladkeuze, domeinregisters en inspectie gebruiken gevalideerde projecties en gedeelde indexen.

- [x] RED: fysiek versus samenstelling/ruimte, filtering per niveau/type, omgekeerde koppelingen zonder herhaalde volledige scans, generieke maateenheden, foutieve domeinvormen en herstel van UI-toestand na pakketwissel.
- [x] GREEN: generieke inspectie en domeinen, begrensde boom/tabladeren, actualiseerbare 3D-weergave, kleuren/transparantie, niveaukeuze en horizontale snede; toon ontbrekende gegevens expliciet.
- [x] Browser: volledig gebouw verschijnt, brononderdeel aanklikken, verdieping/snede/tekening/kosten/planning/ruimten/fundering, groot pakket lokaal openen, terug naar entree, fout pakket, mobiel en vijf thema's.

### Task 5: Verificatie en overdracht

**Files:** README en `docs/reference/{building-coverage.md,building-sources.md,building-verification.md}`.
- [x] Rust-workspace, curatiecontroles, WASM, frontendtests en zelfstandige bouw slagen.
- [x] Onafhankelijke read-only review van de volledige fase; belangrijke bevindingen één herstelronde met regressietests. Geen tweede implementer-/reviewercyclus.
- [x] Concrete aantallen, bronstatus, aannames, ontbrekende inhoud en startinstructies vastleggen. Live ontwikkelserver laten draaien.
