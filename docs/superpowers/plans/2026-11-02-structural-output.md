# Beatrix structural output implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Replace the uncertain entrance calculation with one source-backed foundation-beam output view.
**Architecture:** Curated JSON feeds the Rust IFCX generator; a small validated report renderer uses host selection and drawing navigation. No Studio engine embedded.
**Tech Stack:** Rust/serde, TypeScript, existing Node tests, Vite/Three, private pypdf source inspection.
**Spec:** docs/superpowers/specs/2026-11-02-structural-output-design.md

## Global constraints

- Original private source documents stay outside the repository and website.
- Preserve 2848 physical objects, six source drawings and native Studio bundles.
- All outcomes remain source output; no solver, global approval or invented unity checks.
- Explicit 8510/9010 mm discrepancy, coupled-model context and additional torsion reinforcement note.
- NL/EN and Blueprint tokens; local implementation only, no push/deployment.

## Review focus

- A support result is a coupled-model reaction, not this beam's standalone pile load.
- Partial bending rows must not imply the complete beam meets all design checks.
- Unrelated selection does not acquire this report; selecting a mapped pile keeps its identity.
- Malformed report payloads and missing source/model references fail before rendering.
- Drawing selection preserves the selected report beam/pile and uses actual source mappings.

### Task 1: Curate and generate one report

Files: data/structural-b1.json, src/structural.rs, src/building.rs, src/building_domains.rs; test tests/structural.rs (all paths under crates/ifcx-reference).
Consumes: private source output and existing physical IFCX nodes.
Produces: /structural/foundation-b1 report, /analysis/foundation-b1 member, 5 longitudinal nodes and existing typed report/model links.
- [x] Write and run tests expecting the report, exact pile correspondence and absence of retired entrance nodes. Expected: failure because report does not exist.
- [x] Implement generation and source register update; preserve independent weight formulas.
- [x] Run cargo test --release -p ifcx-reference --test structural. Expected: all pass.

### Task 2: Read-only output view

Files: viewer/src/structural-report.ts, structural-report.css, building.ts, project.ts, i18n/structural.ts; tests/structural-report.test.ts.
Consumes: Task 1 IFCX structuralReport and existing Project identity/selection APIs.
Produces: validated NL/EN report markup and actions using data-select/data-drawing-sheet.
- [x] Write validation/render tests, run before implementation. Expected: missing module or report fails.
- [x] Implement guarded report reader, schematic and tables; integrate both existing tabs and inspector links.
- [x] Run viewer tests and build. Expected: all pass, source fixture route still supported.

### Task 3: Package and demonstrate

Files: examples/reference-school/* and ZIP; docs/reference/structural-output.md and building coverage/README.
Consumes: new generator and report UI.
Produces: consistent generated source/package/prepared browser assets, documented inventory and browser evidence.
- [x] Generate into a new ignored directory, validate then replace only generated reference outputs.
- [x] Run release Rust workspace, Python curation and viewer suites/build; prepare startup assets.
- [x] Browser check selection to beam and piles, CP-21 navigation, NL/EN, light/dark, no edit controls or retired entrance output.
- [x] Review final diff and report outcome without public deployment.

## Execution notes

- Reused the existing isolated cad-workspace on codex/beatrix-structural-output; native Studio source repositories preserved.
- User requested merging Raamwerk/Berekeningen during implementation; one Berekeningen tab now owns the complete output view.
- Source bounds were inspected directly; three support centres match local XY exactly. The torsion reinforcement entry is 58 mm² plus footnote 6), confirmed visually.
- Independent review found dynamic-load/stiffness text, semantic references and pile-to-drawing preservation issues. All three were fixed with RED→GREEN tests and actual native browser checks.
- Two inherited tests froze the retired entrance case: compact archive non-drawing equality and host node/link counts. Their expectations were changed only for the explicitly replaced structural domain, retaining physical/drawing/domain checks. Failed checks were rerun successfully; the remaining Rust binaries were run after the first failing test halted the workspace command.
- Final viewer: 134 passing across full suite and corrected snapshot rerun; Rust 42 passing across workspace and remaining integration binaries; six Python tests; TypeScript and Vite build pass. Native OCS CP-21 import/selection, NL/EN and light/dark verified. No public deployment.
