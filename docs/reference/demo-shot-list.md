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

English Studio exports use curated aliases for Reference School, work-package names and pile-plan names. Original technical/model labels and drawing annotations remain source data; original activity names are retained in native IFC task descriptions. Identifiers, quantities, dates, capacities and totals are unchanged. English source drawings have not been authored as part of this task.

An additional `11-pile-plan.png` records the English Pile Plan interface even though the main video story remains the foundation beam and room.

## Capture correction verified · 2026-11-06

The earlier OCS PNGs were unsuitable: an import/selection acknowledgement did not ensure a readable image. Both have been replaced and visually inspected. Each CAD capture now provides a 1876×886 native drawing viewport, an English UI and the confirmed linked selection. The beam is framed around its first source representation; all eight linked source handles are restored. Room 0.16 retains its four linked annotation handles. The normal native CLEANSCREEN view removes ribbon/palette clutter; no screenshot pixels are edited.

Native browser checks confirm English interfaces in Calc, Planner and Pile Plan and English OCS startup preferences. The project title and curated activity names are English. All five Calc themes, linked CAD selections, Calc total (€397443.12) and Planner task identity passed again without browser errors. Seventeen focused language/adapter/session tests and the TypeScript/production Vite build passed. Pinned Studio binaries and their source-delivery archive were unchanged.
