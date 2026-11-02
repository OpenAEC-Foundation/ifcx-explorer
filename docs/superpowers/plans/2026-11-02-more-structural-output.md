# Additional Beatrix foundation outputs

Approved extension of the existing read-only source-output design. Reuse codex/beatrix-structural-output and the existing viewer, without public deployment.

Goal: add source-backed beams 14 (member16), 16 (member18),19 (member21), retaining beam1, shared identities and all original building geometry. Generalize the existing view just enough for multiple reports, shared-pile selection, source-page metadata and segmented loads. Preserve all ULS/SLS context and partial-coverage warnings.

- [x] Curate source pages68/70,74/76,83/85 plus common model/output pages; verify actual pile coordinates and CP-21 mappings. Keep originals private.
- [x] Add tests for all four source records, orientation/positions, specific source anchors, segmented loads and shared-pile report choice; observe RED before code.
- [x] Generate all records with per-report analysis nodes, typed model links, original report IDs and source member numbers. Add optional metadata to the existing v1 profile, preserving old single-report documents.
- [x] Generalize captions/schematic, report picker and explicit shared-pile choice. Values and source pages derive from the selected record, with no invented moment curve or overall pass label.
- [x] Generate and validate package, refresh prepared startup, run appropriate suites/build, inspect all four reports and model/drawing navigation in the browser. Independent review before completion; local commit, no main push.

Review focus: wrong beam/group-vs-member numbering; footnote6 mistaken for extra digit; local XY correspondences mistaken for global/NAP registration; different segment lengths silently rendered full-length; shared pile silently choosing the first report; captions or UI names retaining beam1; missing optional metadata breaking older packages.

Completed: all four reports, 45 source bending rows,35 selected force records,27 displacement rows,14 pile support links and25 new torsion zones. Source pages and footnote6 visually verified. Prepared ZIP SHA256 4f57d230302ac0dbbcb3b6e9aaf28f941b61c93c35dad0aeeecff4108eece53a,16905944 bytes.

Verification: full Rust workspace43 passed; full viewer136 passed; Python6 passed; TypeScript and Vite production build passed; browser exercised each report, accessible diagram selection, persistent selected pile on CP-21 and native selection acknowledgements, same native CAD document for all four cases, NL/EN and light/dark. Independent review found no important/critical issues; keyboard context was made consistent with clicks. Original documents and private inspections remain outside publication. No push or deployment.
