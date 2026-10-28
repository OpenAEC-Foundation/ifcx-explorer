# Compact linked drawings Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans inline. No implementer agents. One fresh final code review.

**Goal:** Smaller source-based default drawings with original linework, useful annotations and model links; exact full archive retained.
**Architecture:** Reproducible Python compact-source authoring and audited frozen seeds; existing Rust generation/bindings and actual OCS import unchanged in responsibility.
**Tech Stack:** Python standard library, existing Rust CAD exporters/readers, TypeScript viewer and pinned native OCS.
**Spec:** docs/superpowers/specs/2026-10-28-compact-linked-drawings-design.md

## Global Constraints
Preserve originals/full seeds/parked BP22 working copy, nine drawing roots, all non-drawing domain bytes and existing servers. No new native binaries, core fork, automatic publication or writeback. Exact archive SHA/20,110,859 bytes as spec.

## Review Focus
- View selection must retain crossing/rotated geometry and block/dimension dependencies; fail on unknown shapes rather than omit.
- Text collisions must respect orientation/space/meaning; no removal of different linked numbers or critical pile facts.
- Compact seed/model/room baselines cannot be reapproved during generation; crop/namespace remap must not retain dangling references.
- Archive must be immutable and excluded from default ZIP/browser assets; unreferenced resources/source notes must not reintroduce3D content.
- Actual native selection/editing/tab caching must work for first-floor/roof and retained plans; default demo counts cannot conceal missing model identities.

### Task1: Audit/archive and compact authoring
Files tools/drawing_import/compact.py,test_compact.py; examples/archives/full-source-drawings/{reference-school.ifcx.zip,manifest.json}; data/demo.
- [ ] RED tests for view clipping, nested references, no3D, exact source geometry preservation, duplicate/rotated/protected text and deterministic report. Run unittest missing module →FAIL.
- [ ] Implement compact_document(document, profile) -> (document, report), original source selection, dependency closure and bounded annotation cleanup. GREEN focused tests then existing15 tests.
- [ ] Preserve exact full package and record source/view profiles. Produce smaller separate seeds; original full seeds stay unchanged.

### Task2: Source first-floor/roof and generator integration
Files existing sheet_curate/sheet_assemble optional profile configs; source_drawings.rs, ground_drawing.rs; data/demo reviewed baselines; Rust integration tests.
- [ ] Reuse BP22 curated source read-only; inspect/select/convert BP23 private DWG via existing strict pipeline, recover explicitly diagnosed omissions.
- [ ] RED default output uses nine roots including source first/roof, compact seeds pin checksums, rejected changed model/room/seed. GREEN load compact seeds with checked baselines and keep all other domain bytes identical.
- [ ] Generate exact deterministic examples/ZIP; validate strict reader for all six source sheets, archive and file hashes, native owner closure and truthful coverage reports.

### Task3: Viewer/docs and qualification
Files viewer/tests relevant source metadata expectations, README/docs/reference and compact verification JSON.
- [ ] Update historical/full-sheet assertions to original full seed/archive coverage; add compact-published package and source metadata tests. Maintain actual-import qualification and selection checks.
- [ ] Full Rust/Python/viewer suites and production build; actual OCS six-sheet imports and CAD↔model/room, native text/dimension edit, cached tabs. Visual review of texts at usable zoom.
- [ ] Record bytes/timings/remaining limitations. One fresh final review and Important RED→GREEN fix pass. Commit/integrate/private push; update5173 under existing authorisation.
