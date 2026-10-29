# Embedded Studios Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Inline execution authorized by user; complete all three Studios.

**Goal:** Native Calc, Planner and Pile Plan panels in the IFCX explorer, with persistent sessions and self-contained static assets.
**Architecture:** Lazy isolated frames, original native adapters, source-pinned assets and checked parent-frame bridge. Calc uses mountIsolated.
**Tech Stack:** TypeScript, Vite, React app builds, native WASM readers, postMessage, node:test, browser verification.
**Spec:** docs/superpowers/specs/2026-10-29-embedded-studios-design.md

## Global Constraints
- No public publication or automatic IFCX writeback.
- Preserve private source dossiers, external checkouts, sibling worktrees and user servers.
- One persistent instance per app per accepted project; rejected replacements preserve sessions.
- Real imports/readbacks required; native quantities/dates/identities/synthetic flags preserved.
- Bundled assets include hashes, provenance and licences; no remote app or development-server dependency.

## Review Focus
- Rapid domain switches and accepted/rejected package replacement cannot publish stale imports.
- Native edits survive hiding and revisiting; an export reads the live document.
- Wrong origins, frame windows, tokens, malformed messages and duplicate init cannot import/export.
- Missing assets/load errors are visible and retryable without silently loading samples.
- Static base paths and worker/WASM URLs resolve offline; initial model does not eagerly fetch Studios.

### Task 1: Pinned native frames and bridge
Files: integrations/embedded-receiver.ts; integrations/build-embedded-studios.mjs; integrations/embedded/*.patch; viewer/vendor/studios/manifest.json, packed assets; viewer/scripts/prepare-studios.mjs; viewer/tests/embedded-protocol.test.ts.
Interfaces: parent bridge receives init/export with exact source/origin/channel and returns loaded native summary/readback; Calc uses upstream mountIsolated/getProjectJson.
- [ ] Write and observe failing bridge tests for authentication, duplicate init, cancellation and native acknowledgement.
- [ ] Build Calc's official frame and isolated loader from pinned source. Build Planner/Pile with native reader/writer adapters in isolated integration copies.
- [ ] Add deterministic packed asset manifest, source patches and preparation with hash verification.
- [ ] Pass bridge tests and real native import/readback for all frames.
- [ ] Commit task.

### Task 2: Persistent explorer panels
Files: viewer/src/studios/panel.ts, session.ts; viewer/src/building.ts, building.css; viewer/tests/studio-panel.test.ts.
Interfaces: StudioPanels.show(app,project), hide(), reset(); original studioFile(app,project) converts exactly once per instance; export reads live state.
- [ ] Write/observe failing tests for lazy creation, retained instances, queued replacement, retry and stale reply fencing.
- [ ] Add Calc, Planner, Pile native panels and expand/download actions. Retain existing reference data/navigation and external-open actions.
- [ ] Reset only on accepted project replacement; preserve state on hide and errors.
- [ ] Pass focused tests and typecheck/build.
- [ ] Commit task.

### Task 3: Production qualification
Files: integrations/verify-embedded-studios.mjs; docs/reference/embedded-studios.md and verification JSON; README, third-party notices.
- [ ] Verify exact native imports (2703 Calc rows/397443.12 EUR,22 tasks/5 dependencies,36 valid piles/6 CPT/108 capacities), identity preservation and source flags.
- [ ] Change a native value per app, switch among all panels, export/read back; prove the same instances retain edits.
- [ ] Test selection-aware reference navigation, rejected/accepted package lifecycle, wrong-message fencing and lazy fetching.
- [ ] Run viewer full suite/build, appropriate reference checks and static production browser test.
- [ ] Fresh read-only whole-branch review; fix Important/Critical findings once with RED->GREEN proof.
- [ ] Commit, integrate into active viewer and push private remote under standing authorization. Preserve borrowed worktree.
