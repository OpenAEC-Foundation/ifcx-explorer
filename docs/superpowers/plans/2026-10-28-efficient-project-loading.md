# Efficient project loading Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans inline, task by task. No implementer agents. One fresh final review.

**Goal:** Reduce project and first drawing opening time without weakening integrity, composition, native validation or model coupling.
**Architecture:** Immutable live WASM project session, original-parse CAD descriptors and exact source-equivalence provenance; lazy verified bytes. Actual OCS import returns source identities and diagnostics; one native document cache per project.
**Tech Stack:** Existing Rust/wasm-bindgen, TypeScript/Vite, pinned OCS/opencaddocument and local bridge.
**Spec:** docs/superpowers/specs/2026-10-28-efficient-project-loading-design.md

## Global Constraints
Preserve originals/private repository, BP22/other work,5174 and other servers. No parser fork, schema migration, CAD writeback or silent approximation. Keep archive/checksum/reference/overlay/stale checks and exact native binary provenance. Main0b8d7f1 remains stable until verified.

## Review Focus
- Multiple owners/partial overlays/restoration/null/additional fields: equivalence must match final semantic nodes, never raw bytes that miss overlays.
- Asynchronous source replies after failed/replaced project loads and closed/reopened native tabs must not bind wrong documents.
- Native mapping must come from the actual opened document, include layouts, expose loss/failure, and never accept predicted identities.
- Worker lifetime and large data transfers: no eager CAD sources, duplicate imports, leaking old projects or losing current project on rejected input.
- Native binary patches/build pins must be reproducible and preserve existing layouts, dirty/unrelated tabs and source data.

### Task1: Reuse parsed project data and serve drawing bytes lazily
Files: crates/ifcx-project/src/{package,graph,lib}.rs and tests; crates/ifcx-wasm/src/{project,session}.rs and tests; viewer/src/{loader.worker,project-loader,native-cad,cad-panel,building,project}.ts and tests.
- [x] RED document observer/exact source equivalence (collision, restoration, unused docs); GREEN record original fingerprints only for collided paths.
- [x] RED stateful metadata-only9drawing sources plus exact lazy bytes/reject changed composition; GREEN opaque immutable ProjectSession with one initial parse.
- [x] RED lazy worker client fences failed/new project and request errors; GREEN persistent worker ownership and CadPanel source callback.
- [x] Build release WASM, tests and viewer build. Browser verify package counts, no eager CAD bytes and lazy drawing compatibility before native API change.

### Task2: Return actual import identities from OCS
Files: isolated pinned native OCS source; minimal retained patches/build recipe in this repo; viewer/vendor/ocs and native-cad/controller/panel tests.
- [x] Inspect exact worker/open/control metadata route and establish pinned isolated build sources; no shared source mutations.
- [x] RED actual IFCX source path/handle/layout and loss/failure acknowledgement including close/reopen; GREEN carry import outcome through worker and successful document opening.
- [x] RED host uses returned actual mapping, never preflight worker or stale reopened mapping; GREEN direct import with existing identity/selection fences.
- [x] Build/record/hash native artifacts; preserve compatible original CAD comparison protocol, existing cached paper/edit behavior.

### Task3: Qualify and integrate
- [x] Required Rust/Python/viewer suites and production builds; no original/example data changed.
- [x] Real package/model and actual CAD↔model/room/native tab/closed-tab checks with one native runtime; malformed input and failed switches remain safe.
- [x] Measure production package and first drawing times against retained baseline; capture byte/import/worker counts and limitations.
- [x] One fresh read-only final review, one RED→GREEN fix pass for Important findings; record decisions/deferred minors, commit/integrate/private push and update5173 under standing authorization.
