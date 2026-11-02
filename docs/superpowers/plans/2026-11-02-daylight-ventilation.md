# Daylight and ventilation implementation plan

> **For agentic workers:** Use superpowers:executing-plans, continuing the existing isolated worktree.

**Goal:** Show linked, read-only daylight and ventilation source output.
**Architecture:** Curated JSON -> typed IFCX reports -> existing Calculations panel; retain source/current room differences.
**Tech Stack:** Rust/serde_json, TypeScript, existing Blueprint CSS and native OCS panel.
**Spec:** ../specs/2026-11-02-daylight-ventilation-design.md

## Global constraints
Original private dossier stays private. No solver, compliance recomputation, public deployment, unrelated Studio changes or invented geometric window links. Preserve structural output and real model geometry. Pile-capacity route remains parked.

## Review focus
Renumbered BG rooms; missing/combined sanitary identities; first-floor learning-plaza area mismatch; absent occupancy vs zero; source daylight totals differ from rounded component sums. Test all five explicitly.

### Task 1: Source records and package
- [x] Write source-anchor and selection regression tests; observe missing-feature failures.
- [x] Curate visually checked ABB-21 pages6-11 to data/environmental.json with source values, original labels, units, page/date and explicit correspondence status.
- [x] Add environmental.rs generation, schema and typed report links, source register, private-source-free output.
- [x] Validate generated package and source totals/links, preserving all existing content.

### Task 2: Viewer
- [x] Add report validation, room selection and read-only report view with category navigation; keep original/current area separate and unknown capacity explicit.
- [x] Tests for malformed references, occupancy, source rounding, unrelated selection, NL/EN and HTML escaping. Run focused tests.
- [x] Verify real OCS drawing navigation and room identity; inspect both themes.

### Task 3: Completion
- [x] Regenerate ZIP/prepared startup; run Rust workspace, Python curation, viewer tests and build.
- [x] Fresh review of final diff, document correspondence limits and verification; local commit only.

Completed locally: 11 daylight /23 ventilation records,30 reports linked to19 rooms; four explicitly unlinked sanitary/corridor records. Existing room annotations now participate in drawing destinations; native selection acknowledged on both BP-21 and BP-22. RED/GREEN regressions covered room identity, annotation destinations and isolated room selection. Full verification and package identity: ../../reference/daylight-ventilation-verification.json. No push/deployment.

Ruling: user clarified minor area/rounding differences may be ignored in UI; preserve exact source values without discrepancy alerts. Keep material scope differences explicit.
Ruling: keep the existing isolated branch and read-only architecture; no new Studio dependency or calculation engine. The original debug Rust run was stopped after passing its completed groups because it was very slow; the final full release suite uses the README command.
