# Three Studio Handoffs Implementation Plan

> For agentic workers: use superpowers:executing-plans inline; one independent final review.

Goal: Open this IFCX project in real local web versions of Planner, Calc and Pile Plan with native converted data and acknowledged transfer.
Architecture: Native adapters + versioned web handshake + small reproducible app patches; source facts/test fixture live in IFCX.
Tech stack: Rust IFCX generator, TypeScript host/receivers, pinned upstream React/Vite/WASM applications.
Spec: docs/superpowers/specs/2026-10-27-studio-handoffs.md

## Global constraints

Preserve existing managed worktree and all earlier uncommitted work. Original dossiers and external app checkouts read-only. Viewer5173, local apps5174/5175/5176. No publication. Synthetic capacities explicitly labeled in every exported/opened representation; do not forge a Geofunda document.

## Review focus

1. A wrong window/origin/token or stale tab must never import data or acknowledge success.
2. Cost re-evaluation must preserve direct totals and avoid adding default markups/VAT.
3. Planner calendar/end-date conversion must not silently change source dates or dependencies.
4. Pile IDs/forces/CPT registration must not conflate real measured inputs with synthetic test resistance.
5. Native open/save/readback must preserve IFCX references and leave original viewer/project/CAD state unchanged.

## Tasks

- [x] 1. Curate pile loads and CPT layout, deterministic synthetic resistance seed, schema/provenance and generator integration. Test source pairs/geometry and explicit synthetic status RED→GREEN.
- [x] 2. Native converters in viewer/src/studios and tests for the full actual project: Planner, Calc, Pile Plan native formats, totals, dates, reference roundtrip and invalid inputs.
- [x] 3. Shared opener/receiver protocol + pinned target app patches and local bootstrap scripts. Hostile/stale/window/timeout tests RED→GREEN, native import acknowledgement, visible status and synthetic marker.
- [x] 4. Buttons in Planning/Cost/Foundation, local servers and actual browser/end-to-end readback verification. Documentation and existing suites/build.
- [x] 5. One final read-only review and one Important fix pass, leave required dev servers available.

## Ledger

Base:c6f66fb715b2847c52a68a8399157c1cefbb0240 plus preserved prior uncommitted changes. Existing linked worktree verified; no new root checkout/worktree.
Pre-flight: Task1IFCX fields feed Task2native adapters; Task2files feed Task3import handlers; Task3acknowledgement feeds Task4UI status. Inspect real target readers before fixing adapter formats.
Ruling: use isolated local app copies and receiver patches rather than alter/deploy current public sites — user authorized implementation and web launch, not publication — public deployment remains separate and local services must run for this demonstration.

Task 1: Python curation tests 3/3 GREEN after missing-module RED. PP-21 36 identity controls, global force anchor, registration tolerance .01 mm; 108 explicit synthetic capacities.
Ruling: ST-2 is digitized as approximate relative layout with an illustrative model anchor, marked indicative-registration-test throughout — the dossier has no checked shared coordinate control — unsuitable for actual location-dependent engineering until verified.

Ruling: Planner uses port 5177 because 5174 belongs to a separate active Pile Plan worktree. That process stays intact; launcher/config use 5177 consistently.

Task 2 native reader evidence: Planner 22 tasks/5 dependencies/2703 links roundtrip passed. Calc real engine exposed normUnitPrice requirement and per-line cent rounding difference (397442.464 vs397443.12). Ruling: export effective native rate = IFCX rounded line amount / unchanged source quantity; persist original nominal rate, quantity, amount and rounding rule in native notes. This preserves all line amounts and exact displayed total; native displayed unit rates can have extra decimals.

Task 1 complete: Python4/4, Rust integration1/1, 36 checked loads/6 indicative CPTs/108 explicit synthetic capacities. Latest steering: selected piles native core36/36 valid, max UC .823529.
Task 2 complete: actual native readers/writers passed browser save/reopen; Planner22/5/2703refs; Calc2703/EUR397443.12; Pile36/6/108 +36 physical refs.
Task 3 complete: origin/window/token/version/app checks, one import, expiry, popup/download paths; protocol/opener3/3. Pinned setup idempotently checked. Local apps5177/5175/5176 running.

Task 4 complete: full Rust workspace47/47 (PYO3_PYTHON3.12), viewer53/53 before review fix, all four TypeScript checks and build green; real apps native readback passed, screenshots inspected.
Final review: Important pending native load could outlive sender cancellation/expiry. Fixed with authenticated cancel, receiver deadline retained, AbortSignal + precommit checks in each native receiver and preack check. Receiver regression RED (missing guard) to GREEN; focused handoff4/4. No other findings or deferred minors. Declined geotechnical correctness (explicit fiction), original private drawing re-digitization (prior task), unrelated old CAD, public deployment (outside local scope), running full Rust (now complete).

Task 5 complete: one independent read-only review, one Important cancel/expiry fix with RED to GREEN. Final original-worktree viewer54/54, Rust47/47, Python4/4, native3/3 and fresh build passed; no deferred review minors.
Repository extraction authorized by user: new private OpenAEC-Foundation/ifcx-reference at C:/Users/bjorn/Documents/OpenAEC/ifcx-reference. Three local crates only; reusable ifcx-core is pinned externally to the already-tested compatibility commit published on a separate ifcx-rs branch; main unchanged. Original working copies preserved. GitHub visibility verified PRIVATE before first push. Generated/runtime files remain ignored.

New repository validation: external core resolved remotely, cargo check green, WASM rebuilt from external dependency, Python18/18, viewer54/54 + build, three app typechecks and real native browser3/3 passed after moving all four dev servers to the new map. First cold browser-run hit Playwright popup30s while heavy tests/initial bundles ran; native diagnostic showed proper popup and status, then verification default aligned to65s and complete rerun passed. User server5174 preserved.

Standalone repository final verification: cargo test --workspace 31/31 passed with external core; all native readbacks, 54 viewer tests, 18 Python tests and production viewer/WASM builds green.
