# Native linked selection implementation plan

> Execute inline with superpowers:executing-plans; one final independent review.

Goal: remove external launch UI and reveal connected records inside native Studios.
Architecture: host graph mapping, bounded authenticated selection messages, native store selection.
Tech stack: TypeScript/React/pinned asset builds.
Spec: docs/superpowers/specs/2026-10-29-native-linked-selection-design.md
Constraints: retain edits; exact source checks; unchanged reference package; no deployment/writeback.
Review focus: first-open selection; rapid navigation; missing ids; collapsed/hidden rows; retained edits/exports.

- [x] Add mapping/receiver tests, observe RED; implement ids/column mapping and acknowledgements.
- [x] Extend Calc/Planner/Pile native bridges, StudioSession.select and inspector routing; remove external launch UI.
- [x] Build native assets, run viewer tests/build and browser import/selection/persistence checks; review, document, commit/integrate.
