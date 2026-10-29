# Publication handoff implementation plan

> Execute inline with superpowers:executing-plans; final independent review.

Goal: colleague can build one clean static artifact and wire workflow/hosting/DNS without changing app logic.
Spec: docs/superpowers/specs/2026-10-29-publication-handoff-design.md
Architecture: verified file inventory, isolated Vite public directory, tar.gz website artifact, machine-readable release gates and Dutch hosting instructions.
Tech stack: existing Node24/Vite/TypeScript, Rust/wasm-pack, system tar. No new dependencies.
Constraints: no deployment/DNS/credential changes; preserve private source dossiers and live viewer; do not invent licensing grants or approvals.
Review focus: stale files omitted; tampered/missing assets rejected; traversal/symlinks rejected; no developer env in build; gates cannot silently pass.

- [x] RED/GREEN inventory and gate tests: explicit runtime checksums, curated package/Blueprint, rejection of unsafe paths and missing attribution; implement allowlisted staging helpers.
- [x] Implement build:site/check:publication, attribution/source supplement and archive/report; verify full production artifact and native Studio browser readbacks.
- [x] Write workflow/TransIP handoff and hosting example; review, run required checks, commit/push under standing authorization. Leave actual release gates honest.
