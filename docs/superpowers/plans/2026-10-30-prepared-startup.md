# Prepared reference startup and background OCS loading

**Goal:** Show the curated reference without re-parsing its ZIP on each visit, then open six native drawings sequentially in the retained OCS workspace; quantify time and browser memory.

**Approved design:** The user approved model-first startup, then OCS/ground floor and the other sheets in the background, with user requests taking priority. No extra design approval needed. Static hosting only; private source dossier and IFCX download unchanged.

**Architecture:** At build time use the existing pinned WASM ProjectSession to validate the exact reference ZIP and export its browser projection and original standalone CAD sources. Publish gzip-compressed content-addressed files plus a small manifest bound to the ZIP SHA. A worker verifies hashes/decompresses prepared bytes; original ZIP loader remains for uploads and fallback. One OCS runtime imports one background document at a time only while the drawing pane is hidden, caching actual native import acknowledgements and mappings. Foreground requests supersede queued work; project replacement cancels all stale work. Preserve edits, layout and selections.

**Implementation:** Execute inline using executing-plans; one final independent review.

- [x] Prepared assets: test builder/runtime integrity, wrong hash/version and fallback; integrate production build and optional dev preparation.
- [x] Worker/host: prepared load without eager ZIP/WASM parse, lazy exact CAD bytes and bounded decompression; normal upload route unchanged.
- [x] OCS queue: tests for foreground priority, hidden-only imports, project invalidation, no duplicate native import; background progress in NL/EN.
- [x] Measurements: same production build/browser/machine for legacy and prepared paths, fresh contexts and repeat runs; model-ready/frame paint, OCS ready, first/cached switches, all six native acks; JS heap plus whole browser process working/private bytes, label limits explicitly.
- [x] Browser regressions: navigate during import, select linked pile on two sheets, edits/layout retained, replace package, source corruption fallback; focused tests/TSC/production build and necessary packaging verification.
- [x] Document results/asset sizes and review final diff. Keep changes on workbranch until release authorization.

**Measurement caveat:** Whole-process memory includes browser/GPU/worker costs and shared pages; JS heap alone excludes WASM/GPU. Compare identical browser configuration and retain raw samples. Do not claim instantaneous or universal improvements.

## Progress
Initial code read completed; baseline release071dbc6 is live. Existing isolated worktree reused with clean branch codex/prepared-startup. Current projection140.3MB raw/19.7MB gzip; six CAD sources54MB raw,3.9MB in ZIP. No native vendor changes planned.

Independent review findings fixed: exceptional CAD source fetch falls back to hash-verified original ZIP; browser-hidden checked again at queue dispatch; required Vite ES-worker config included in downloadable source whitelist and extraction verification. Product metrics are in docs/reference/startup-performance.json. Browser fallback, foreground priority, pause/resume and package replacement all passed. All127 viewer tests,6 source-archive tests, TypeScript and normal production build pass. Browser corruption fallback, priority, pause/resume and package replacement pass. Final packaging gate: execute build:site and verify:site once on this committed branch; evidence is written to ignored viewer/release.
