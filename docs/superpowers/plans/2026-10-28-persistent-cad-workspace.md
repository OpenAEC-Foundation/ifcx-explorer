# Persistent CAD workspace

User explicitly requested that Open CAD Studio remain loaded when changing drawings. Base75360e6; separate worktree so the BP22 expansion is preserved. Execute inline with TDD and one fresh final review.

Design: one persistent iframe and native Studio runtime per opened project; lazy cached native documents keyed by sheet+verified SHA. A source-free activation probe reuses an existing document; only a missing/closed native document requests source bytes. No cached document is closed/replaced on sheet switch. Per-document selection state, paper layout, zoom and edits remain in the native app. Host callbacks must match current project, requested sheet, confirmed native document and latest controller revision. A new project resets the workspace. Existing original/replace protocol remains compatible.

1. RED native bridge cache/edited document/closed-tab/rejected activation tests; GREEN activate protocol and hashes/provenance updated, native binary pins unchanged.
2. RED single-workspace controller late-open, cached selection/paper and reopen tests; GREEN one frame/session, dynamic current-sheet selection routing. Existing mapping/layout validation retained.
3. Full viewer tests/build and real browser proof: same frame/window marker and one Studio bootstrap across ground→PP21→ground→CP21 switches; distinct retained native document IDs, no reimport on return, both selection directions and paper retained. Final independent review, one Important fix pass, commit/integrate private main and update5173; then resume BP22.

Review focus: late operations/document IDs with colliding numeric handles, closed native tabs, failed activations and active CAD commands, preservation of dirty and unrelated tabs, no wrong-sheet selection or repeated large payloads. No Rust/data/core/native-binary changes in this increment.

Completed2026-10-28: steps1–3 verified. Viewer67/67, build and real native browser acceptance passed, including both post-rejection recovery routes. One final review Important fixed and regression checked. Integration follows standing user authorization; sibling BP22 work remains preserved.
