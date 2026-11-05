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

Captures use 1920×1080 at deviceScaleFactor2. `.studio-dev/demo-route/` contains real 2× screenshots on logical panel boundaries: building, foundation beam, CP-21, load diagram, cost grid, planning, room, daylight, ventilation and the room’s selected native BP-21 plan annotation. Full-window view is only an establishing shot; use native panel crops for detail. Original private dossiers are never capture inputs.

For repeatable foundation framing: select beam 1 from Calculations, choose category Fundering, enable Show piles, then Focus. Foundation beams use a higher camera angle. For the room: select 0.16 from Spaces; its existing cut/marker provides the interior view. A fresh browser/session avoids carried-over native Studio edits.

All heavy local builds/tests/captures must run through the shared computer-wide build_slot.py. Keep the development server outside the slot.

Calc stays in its desktop grid in the isolated Explorer panel, including below its normal 760px mobile breakpoint. The standalone Studio keeps its native responsive behavior.

## Verified locally · 2026-11-05

- Viewer: 162 tests passed; TypeScript and production Vite build passed. Rust and building geometry were unchanged.
- Native Calc: pinned 2026.45.0 build; desktop startup at 700px and resizing at 600/700px; selected beam row fully visible above totals; all five Blueprint themes retain the same frame. Export has 2703 priced items and total €397443.12.
- Native OCS: CP-21 beam selection and BP-21 room selection acknowledged. Planner acknowledges the linked `/planning/work-8` task. Room 0.16 daylight and ventilation views captured. No browser errors.
- Publication checks passed with official LGPL/GPL notices and exact patched Calc source. Source inventory: 61182 members; archive 390580873 bytes; SHA-256 `da5a71666dd1bf935c32829036ab7dd896ac6b6f6dce2b147b92d69c2bf696bc`.
- Runtime/capture evidence remains in `.studio-dev/demo-route/report.json`, `calc-layout.json`, `calc-native.json` and the ten screenshots. Captures are local, not a rendered video or a public deployment.
