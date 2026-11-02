# Daylight and ventilation source output

Continue the approved read-only calculation-output approach: curate ABB-21 (27 October 2023), pages 6-11 into IFCX and present linked room reports alongside structural reports in the existing Calculations tab. No solver, new compliance claim, editing, original document publication or Studio dependency. Pile-capacity calculation and Structural Studio export remain parked.

Alternatives: embedding a full calculation editor adds scope contrary to the user's viewer intent; PDF-only viewing loses model identity and structured output. Extend the established source-output view instead, as authorized by the user asking to continue calculations with daylight and ventilation.

The user clarified that minor area and rounding differences may be ignored in the demonstration UI; retain their source data without prominent discrepancy warnings.

Keep 11 daylight records (including 21 window-group rows) and 23 ventilation records. Preserve exact source values, rounding and source verdicts; ventilation Vben is required flow, not demonstrated installation capacity. Preserve blank occupancy cells as absent, not zero. Floor totals are independently transcribed, not silently replaced by sums.

Room identity correspondence is separate from calculation applicability. Store explicit number/name correspondence and version warnings; do not infer room boundaries or individual window identities. Unclear combined sanitary scope and missing first-floor corridor remain unlinked. Retain source and current room areas side by side, particularly first-floor learning plaza and renamed room 0.11. Ground-floor ventilation uses a different numbering scheme.

UI: Structure / Daylight / Ventilation within Calculations, searchable-by-selection room overview, source input/output detail, current room, original page/date, warning and native drawing navigation. NL/EN and existing themes. Selecting a room must preserve a real room identity; no fictitious room mesh. Drawing navigation uses existing verified CAD bindings only. Keep all four structural reports and six sheets intact.

Verify source pages visually; unit tests for source anchors, unknown occupancy, ambiguous mapping, source rounding, escaping and malformed records; package schema/link validation; existing suites and production build; real browser room/detail/drawing navigation. No push/deploy.
