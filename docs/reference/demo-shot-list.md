# IFCX Explorer · connected building video

Scope: approximately three minutes. Real application crops/clips on OpenAEC white graph-paper compositions, with short English headings beside the images. Follow product-videos/skills/openaec-video; this repository provides the working Explorer and capture material, not a rendered video.

## Story

- 0–20s: whole building, briefly reveal its foundation. Establish one connected building.
- 20–105s: Foundation beam 1 → native CP-21 drawing → original load/spring scheme and reinforcement output → quantity/cost in Open Calc Studio → linked Planner activity. Keep the beam identity as the visual thread.
- 105–160s: Ground-floor room 0.16 / Group room 7 → room marker and real plan → daylight and ventilation records. Shift from supporting the building to using it.
- 160–180s: bring the views together around one IFCX project package and the standard OpenAEC end card.

## Exact objects and supported meaning

- Beam: `/elements/af985e46c47254ef82e212d9aaf52181`; report `/structural/foundation-b1`; drawing `/cad/d8`. Display alias is Foundation beam 1 / Funderingsbalk 1. Original model name/ID/geometry stay intact. The source analytical length and physical model extent remain distinct.
- Room: `/spaces/0.16`, Group room 7; daylight required 2.5865 m², equivalent 8.36 m²; source ventilation requirement 255 dm³/s. Both are recorded source results, not a live assessment of the present model or delivered ventilation capacity. Space marker is indicative; source area remains the register value.
- Budget and schedule are illustrative. App import preserves existing quantities, IDs, notes and total €397443.12. No automatic writeback or cross-app recalculation is demonstrated.

## Capture route

Use `integrations/verify-demo-route.mjs` with the usual PLAYWRIGHT_MODULE, STUDIO_BROWSER, IFCX_VIEWER_URL and STUDIO_TEST_OUTPUT variables. It opens the real prepared package, verifies native CAD/Calc/Planner acknowledgements, tests all five Calc themes without replacing the frame, exports the actual budget and writes a JSON result.

Explorer, Calc, Planner and Pile Plan captures use 1920×1080 at deviceScaleFactor2. OCS is captured in a separate fresh 1920×1080 context at native deviceScaleFactor1: the pinned Iced web build mis-scales its interface and canvas at DPR2. Do not upscale the CAD bitmap or label it a 2× capture. Use the expanded pane and native CLEANSCREEN command, then refit the selected source representation after resizing. The full linked CAD selection is restored before capture. `.studio-dev/demo-route/` contains real screenshots on logical panel boundaries: building, foundation beam, CP-21, load diagram, cost grid, planning, room, daylight, ventilation and the room’s selected native BP-21 plan annotation. Full-window view is only an establishing shot; use native panel crops for detail. Original private dossiers are never capture inputs.

For repeatable foundation framing: select beam 1 from Calculations, choose category Fundering, enable Show piles, then Focus. Foundation beams use a higher camera angle. For the room: select 0.16 from Spaces; its existing cut/marker provides the interior view. A fresh browser/session avoids carried-over native Studio edits.

All heavy local builds/tests/captures must run through the shared computer-wide build_slot.py. Keep the development server outside the slot.

Calc stays in its desktop grid in the isolated Explorer panel, including below its normal 760px mobile breakpoint. The standalone Studio keeps its native responsive behavior.

## Verified locally · 2026-11-05

- Viewer: 162 tests passed; TypeScript and production Vite build passed. Rust and building geometry were unchanged.
- Native Calc: pinned 2026.45.0 build; desktop startup at 700px and resizing at 600/700px; selected beam row fully visible above totals; all five Blueprint themes retain the same frame. Export has 2703 priced items and total €397443.12.
- Native OCS: CP-21 beam selection and BP-21 room selection acknowledged. Planner acknowledges the linked `/planning/work-8` task. Room 0.16 daylight and ventilation views captured. No browser errors.
- Publication checks passed with official LGPL/GPL notices and exact patched Calc source. Source inventory: 61182 members; archive 390580873 bytes; SHA-256 `da5a71666dd1bf935c32829036ab7dd896ac6b6f6dce2b147b92d69c2bf696bc`.
- Runtime/capture evidence remains in `.studio-dev/demo-route/report.json`, `calc-layout.json`, `calc-native.json` and the screenshots. Captures are local, not a rendered video or a public deployment.

## English capture settings

`integrations/demo-cad-capture.mjs` supplies the fresh-context capture preferences: browser locale en-US, Explorer en, Planner native `ops-locale=en`, Calc native `lang=en`, Pile Plan auto-detection from en-US, and OCS native `settings.language=en-US`. These are capture-context settings; they do not overwrite preferences in the user's own browser. Assert rendered English File controls in each web Studio and inspect the canvas-rendered OCS interface visually.

English Studio exports use curated aliases for Reference School, work-package names and pile-plan names. Original technical/model identities remain source data; original activity names are retained in native IFC task descriptions. The six demonstration drawings now contain derived English text from a reviewed exact-match catalogue; edited MTEXT retains original content and placement in demoTextEdit metadata. Identifiers, quantities, dates, capacities and totals are unchanged. Original Dutch drawing seeds and full archives remain untouched.

The optional `11-pile-plan.png` shows the English Blueprint interface in the lower Explorer pane, with the existing piles in a neutral context layer.

## Capture correction verified · 2026-11-06

The earlier OCS PNGs were unsuitable: an import/selection acknowledgement did not ensure a readable image. Both have been replaced and visually inspected. Each CAD capture now provides a 1876×886 native drawing viewport, an English UI and the confirmed linked selection. The beam is framed around its first source representation; all eight linked source handles are restored. Room 0.16 retains its four linked annotation handles. The normal native CLEANSCREEN view removes ribbon/palette clutter; no screenshot pixels are edited.

Native browser checks confirm English interfaces in Calc, Planner and Pile Plan and English OCS startup preferences. The project title and curated activity names are English. All five Calc themes, linked CAD selections, Calc total (€397443.12) and Planner task identity passed again without browser errors. Seventeen focused language/adapter/session tests and the TypeScript/production Vite build passed. Pinned Studio binaries and their source-delivery archive were unchanged.

## English drawing text and room-label cleanup

The reference generator now applies an English demonstration presentation after reviewed drawing enrichment and before sealing. Catalogue: `crates/ifcx-reference/data/demo/english-text.json`; implementation: `src/english_drawings.rs` in that crate. The 457 exact-match entries include rendered words and source-authored drawing labels; numerical engineering values and sheet/technical marks are preserved. New package: 17244681 bytes, SHA-256 `bda8770493126e3b0f9e30e1b527961a1cb96b74f2caa05908522c37c2251765`.

Room tags retain their separate linked CAD identities. They are given sufficient single-line width and explicit vertical spacing; the original top room-number anchor stays fixed. Room 0.16 shows `0.16`, `Group room 7`, `51.11 m²`, `Habitable room`, with the separate `total 28 pupils` note below it. The original texts and layout values remain in demo metadata; no room area or source geometry is recomputed.

Verification compared all 75820 CAD nodes with the prior package: native non-text geometry, dimension definitions, measurements, child ownership and model links are unchanged. All six source seeds remain byte-identical. The only non-drawing domain update is the room-context derivation fingerprint closure; its spatial facts are unchanged. The generated package validates as 25 documents, 85621 nodes, 342236 links and zero warnings. Native OCS imports/selects the beam and room successfully; both screenshots were visually inspected. Latest dedicated captures: `.studio-dev/demo-english-text/`; the corresponding canonical demo-route images were refreshed too.

CalcSheet web status and GEF source availability are recorded separately in `calcsheet-web-status-2026-11-06.md` and `gef-source-availability.md`. CalcSheet's website is live; its supported read-only document/selection embedding contract remains absent, so the prior wait-for-support decision still applies.

Final verification for the English drawing package: 30 Rust reference tests, 17 focused viewer/Studio tests and the production TypeScript/Vite build passed. No public deployment has been performed.


## Explorer English presentation audit

The English host UI now includes all four storeys, all nine physical categories, the 37 room names and room-use labels, generated work-package names, CPT display names, lintel source conclusions and host loading/CAD/Studio errors. Filter option values retain the original category strings and storey paths; switching languages preserves the selected filters and model selection. Unknown model/type/source names remain verbatim, including the explicit Source name inspector field and source JSON. No package bytes or engineering values changed.

Browser checks used a Dutch browser with an explicit English Explorer preference, exercised both language directions, and inspected the overview, room register/inspector, services, calculations and all three Studio/reference tabs without page errors. This audit initially identified independent native interface preferences in Planner and Pile Plan. The subsequent host-language integration below resolves that interface mismatch; edited document names remain document data. The video capture setup uses a fresh English browser context and explicit native startup preferences, as described above. No native Studio binary or corresponding-source archive changed in this audit.


## Native Planner and Pile Plan language synchronization

Both embedded apps now follow the resolved Explorer language at startup and during live changes, including hidden or still-loading panes. The authenticated bridge accepts only nl/en and serializes asynchronous native locale loading. Planner waits for its native locale startup; Pile skips its standalone saved-language startup only when embedded. Embedded native language pickers show IFCX Explorer ownership and cannot override it through preview, cancel, save or reset. Standalone language preferences are preserved.

Native browser acceptance starts with a Dutch browser and saved Dutch Planner preference, then selects English in Explorer. Both native interfaces become English. A changed Planner task and changed Pile project name survive NL/EN switches, hiding/showing panels and native export. The settings Cancel/Save route preserves the Pile host language. Exactly one import was acknowledged per Studio and there were no browser page errors. Test: integrations/verify-studio-language.mjs. The pinned Studio source revisions, Rust/WASM engines and engineering data remain unchanged.


## Reviewed video reference images

The final English native screenshots, capture evidence and video-agent brief are preserved in [the 6 November reference set](../media/video-reference-2026-11-06/README.md). Open its index.html for the visual gallery.
