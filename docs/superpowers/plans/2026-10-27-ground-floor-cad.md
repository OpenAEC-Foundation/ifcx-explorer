# Gekoppelde beganegrondtekening Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans inline; one fresh read-only review at the end. Do not delegate implementation tasks.

**Goal:** Toon een uitgewerkte beganegrondtekening met maten, teksten en arceringen in een lokaal ingesloten Open CAD Studio, gekoppeld aan het volledige gebouwmodel.

**Architecture:** De bestaande Rust-generator verrijkt de IFCCAD-brontekening en maakt via de gepinde converter een gecontroleerde DXF-cache plus identiteitsmapping. Een zelfstandig CAD-paneel bewaart zijn iframe-/OCS-sessie en vertaalt selectie tussen CAD-handles, tekenobjecten en model-ID's. De runtime wordt gepind en lokaal voorbereid, met vertraagd starten en behoud van de overige projectviewer.

**Tech Stack:** Bestaande Rust/serde/IFCX, IFCCAD + ifccad-convert op commit 2c7a4569804bff090b6cb1d894281bbe3f0b143c; OpenCADStudio runtime commit 2a2d9b55d9a328fb6e2ec4d4adb6b122aa189459; TypeScript/Vite/iframe controlbridge.

**Spec:** `docs/superpowers/specs/2026-10-27-ground-floor-cad.md`, voorstel en uitvoering expliciet goedgekeurd door gebruiker.

## Global Constraints

- Eén beganegrondblad; volledige gebouwinventaris en andere domeinen behouden.
- Alleen openbare gecureerde uitvoer in Git; privétekeningen/volledige tekstextracties blijven lokaal.
- IFCCAD is bron; CAD-weergave is afgeleid en wordt niet stil teruggeschreven.
- Identiteiten en millimeters/meters expliciet; geen nep-ruimtegrenzen of onbewezen bronregistratie.
- Gepinde broncode, hashes en notices bij hergebruik; lokale IFCCAD-repository alleen lezen.
- Lokale uitvoering; geen push, merge of publicatie.

## Review Focus

- Maatwaarde/eenheid en ankerpunten komen overeen, inclusief verticale/negatieve wereldcoördinaten.
- Arceringen vullen gesloten contouren en laten gaten vrij; onbekend materiaal krijgt geen fictieve classificatie.
- Conversie en daadwerkelijke DXF-readback verliezen geen geselecteerde bronkoppelingen of stil geldige informatie.
- Late frame-/conversieresultaten, foutieve mappings en onbekende handles vervangen of selecteren geen ander project.
- Selectie en tabwissels houden CAD-document/camera intact; UTF-8, pakketveiligheid en 3D blijven bruikbaar.

### Task 1: Native tekeninhoud

**Files:** `crates/ifcx-reference/src/{building_domains.rs,ground_drawing.rs}`, `crates/ifcx-reference/tests/drawing.rs`, eventuele gecureerde labelinvoer en bronnenbeschrijving.
**Interfaces:** `ground_drawing::enrich(files, seed, elements) -> Result<()>`; levert een gevalideerde rijke IFCCAD-tekening met eigen modelverwijzingen en afleidingsrecords.
- [x] RED: beganegrondblad bevat native tekst, gewone lineaire/aligned maatobjecten en arceringen; onafhankelijke maatwaarde/eenheid; iedere verrijking heeft geldige bron-/modelverwijzingen.
- [x] GREEN: typed IFCCAD-constructie/encoding, materiaalcontouren en eigen schaalvaste bladopmaak; ruimtegegevens met eerlijke positie-/begrenzingsstatus.
- [x] Native reader, geslotenheid/gaten, determinisme en regressies controleren; commit.

### Task 2: CAD-cache en gekwalificeerde mapping

**Files:** `crates/ifcx-reference/src/cad_preview.rs`, afhankelijkheden, schema en gegenereerde `examples/reference-school`.
**Interfaces:** preview bevat DXF-bytes, SHA-256, eenheden, conversiediagnostiek en `IFCX entity ↔ written CAD handle/layout` mappings.
- [x] RED: daadwerkelijk geschreven DXF opent met tekst/maten/arceringen; mappings wijzen naar teruggelezen entiteiten; onbekende/ongeldige mappings worden afgewezen.
- [x] GREEN: bestaande gepinde IFCCAD-converter gebruiken; broncontext behouden in IFCX en CAD-weergave expliciet als afleiding vastleggen.
- [x] Volledig project reproduceerbaar genereren, pakken en valideren; commit.

### Task 3: Lokaal CAD-paneel

**Files:** `viewer/src/cad-panel.ts`, bridge-modules, gepinde runtime/manifest/notices, `viewer/scripts/prepare.mjs`, `viewer/tests/cad*.test.*`.
**Interfaces:** paneel `show(project, drawing, selection)`, `hide()`, `dispose()`; callbacks leveren gevalideerde teken-ID, modelcontext en handle.
- [x] RED: frame/origin/token/documentguards, queue en late resultaten, mapping en tweerichtingsselectie; geen extra documentopen bij selectie/tabwissel.
- [x] GREEN: herbruikbare bridge + lokale OCS-runtime; lazy start en doorlopende sessie, duidelijke start-/foutstatus en CAD-sessiegrens.
- [x] Assetchecksums/licenties en tests controleren; commit.

### Task 4: Integratie, browser en overdracht

**Files:** `viewer/src/{building.ts,building.css,project.ts}`, tests, README en `docs/reference/ground-drawing.md`.
- [x] Tekenpaneel aansluiten op bladkeuze, modelselectie en inspectie zonder HTML-herbouw van de actieve CAD-sessie.
- [x] Browser: echte maten/tekst/arceringen, CAD→model en model→CAD, tab-/blad-/pakketwissel, verkeerde handle, mobiel/thema's, bronpakket lokaal openen, 3D en UTF-8.
- [x] Rust-/frontendtests, WASM indien gewijzigd, productiebouw, nul ontbrekende projectverwijzingen; één onafhankelijke review met één herstelronde voor belangrijke bevindingen.
- [x] Dekkingsgrenzen, aantallen, bronpinnen en verificatie vastleggen; lokaal committen en ontwikkelserver laten draaien.
