# Connected Drawing Set Implementation Plan

> For agentic workers: use superpowers:executing-plans inline, TDD, one final independent review.

Goal: PP-21, CP-21, BDS-21 native CAD sheets with original technical content and proven shared model identities.
Architecture: private read-only curation → public deterministic IFCX seeds → reviewed Rust assembly → lazy per-sheet CAD sessions. Existing project/profile/Studio adapters unchanged.
Tech Stack: Python curation, pinned OpenCADDocument/IFCCAD Rust, TypeScript/Three.js viewer, native CAD WASM.
Spec: docs/superpowers/specs/2026-10-28-connected-drawing-set.md

## Global constraints
User approved this set; no repeat scope/permission gate. Full technical viewports 2/14/5, native route, no original files/title blocks/contact metadata, exact source dimensions, independent roots7/8/9. No unsupported geometry silently omitted. Synthetic/indicative inputs explicit. Keep external ifcx-core pin and current CAD pins; preserve existing BP-21, apps5173/5175/5176/5177 and user5174. Commit/push to private reference repository only after verification; no public deployment.

## Review focus
1. Sheet switches or late native/selection events must never select a different sheet's object or overwrite a cached edited document.
2. Same numeric source handles/paths in different DWGs and repeated view occurrences must remain isolated; definition geometry gets no false physical identity.
3. Angular dimensions, recursive blocks, omitted curves/hatches and viewport clipping must preserve source facts and report every conversion limit.
4. Changed physical model or seed must invalidate/reject reviewed bindings; regeneration must not bless stale source relations.
5. Complete native paper views must preserve scales/readable content; test pile capacities and historical source notices must not be presented as real engineering approval.

## Tasks
- [x] 1. Generic full-sheet private curation, namespacing and dimension/source metadata. RED tests: multi-viewport dependencies, excluded paper/private fields, collision-free paths, angular units, ambiguous authoring IDs. GREEN public technical seeds PP/CP/BDS with exact inventories and native validation, original source checksums and reviewed model bindings.
  Files: tools/drawing_import/{sheet_curate,sheet_assemble,test_sheet}.py; data/{pp21,cp21,bds21}.ifcx.gz + binding JSON; optional native authoring helpers only where necessary.
  Interface: curated JSON + mappings/meta → namespaced native IFCX seed and provenance; no private snapshots in repo.
- [x] 2. Rust assembly adds three new documents from reviewed seeds, derivation bindings and typed links. RED new drawing-set integration tests for roots/view counts/dimensions/identity coverage/seed and model changes; GREEN with pure generic source-drawing enrichment retaining BP21 behavior. Native strict reader must accept all sheets, no source ID collisions.
  Files: crates/ifcx-reference/src/source_drawings.rs, building.rs, tests/drawing_set.rs; examples regenerate later.
  Interface: source seed+reviewed model baselines → packaged drawings and shared model links, nine total drawing roots.
- [x] 3. Lazy per-sheet CAD sessions and general layout validation. RED real state/controller tests for sheet switch, hidden/old event rejection, async worker races and preserved frame state; GREEN CadPanel pool/current-document routing, declared paper layout names and sheet-specific UI. Existing BP21 tests remain green.
  Files: viewer/src/{cad-panel,cad-state,building}.ts, viewer/tests/*cad*.test.ts; native-cad only if needed.
- [x] 4. Regenerate verified package/WASM/assets, real browser cross-sheet roundtrip and visual check; update source/coverage docs and integration check artifacts. Python suite, full Rust workspace, viewer suite/build. One fresh reviewer, one Important fix pass, then integrate into root main/local demo and private GitHub.

## Ledger
Base f5aaf96 (7dde2bf plus worktree ignore). Existing managed worktree belongs to old ifcx-rs repository; native create API cannot select this repository. Ruling: use project-local .worktrees/drawing-set on feature branch, preserve live root demo; cost is one extra local checkout. Public source pin unchanged.
Baseline: viewer54/54 after prepare:assets; initial fixture failure was missing generated CAD assets, resolved by documented preparation. Source DWGs read successfully, original PDFs visually inspected, view counts2/14/5; Linear plus Angular3Pt dimensions require correct handling. User approval covers design; this doc records accepted scope and implementation decisions.
Pre-flight: Task1 namespaced roots feed Task2 and native mappings; Task2 declared layouts feed Task3 validator; Task3 must replace captured first-sheet selection callback and support four independent native documents. Real source has repeated authoring IDs across view occurrences: only unique IFC identity sidecar is authoritative, definitions remain source-only.

Completion: 33 Rust,60 viewer,25 Python tests; native roundtrips all4 rich sheets; visual comparison of PP/CP/BDS paper views; independent review Important angular witnesses fixed RED→GREEN, standalone sidecar namespace Minor deferred and documented. Verified package20,110,859B,26docs,zero warnings.
