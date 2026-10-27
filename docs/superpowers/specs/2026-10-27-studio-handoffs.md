# Three Studio web handoffs

User-approved scope: open web versions in a new tab; integrate Pile Plan, Planner and Calc now; park other drawings. Use invented bearing-capacity values to exercise the route, visibly marked as synthetic and separate from the real dossier. Previous recommendation of one handoff protocol with native per-app adapters is the chosen direction; do not ask again about desktop/web or synthetic values.

## Approaches

Homepage links plus manual file import do not meet the requested project-opening behavior. Shipping whole apps inside the model viewer would unnecessarily tie their releases together. Use native per-app files and a small shared acknowledged receiver, tested against pinned local web copies; include reproducible patches for the target applications. Public deployment requires separate authorization and is not part of local implementation.

## Behavior

Buttons in Planning, Cost and Foundation synchronously open a web tab. A versioned origin/window/token-checked message handshake transfers only the generated native project after the receiver is ready. Success requires a positive import acknowledgement from that application. Popup blocking, unavailable server, failed import and timeout remain visible and offer a native-file download. No project JSON in query strings, no automatic upload, no automatic writeback to IFCX. Existing drawings and CAD session remain intact.

First local targets use fixed loopback ports5174Planner,5175Calc,5176Pile Plan, while the viewer remains5173. Targets and format pins are explicit configuration; production URLs are not falsely presented as already supporting handoff. Separate ignored source copies and published patch files preserve the user's external checkouts.

## Data

Planner:22illustrative source activities, end-exclusive date semantics and dependencies; IFC4.3-native input, stable IDs and explicit IFCX references. Keep source date intent even when a calendar/recalculation would otherwise shift it.

Calc:2703priced rows and correct quantity units/rates; preserve the397443.12EUR illustrative direct-cost total, hierarchy and physical references. Use native ifcCalc2.x, zero unintended staart/VAT, and validate with the real reader/calculation engine. No repeated assembly quantities.

Pile Plan:36new piles become real load points after pairing PP-21 force labels and model positions;35existing piles remain reference-only. Six CPT locations are drawing-derived with explicit registration/accuracy status, never claimed as surveyed RD positions. Preserve NAP tip levels separately from IFC Z. Generate a deterministic synthetic capacity matrix with source/status at project, input and UI level; not a fabricated Geofunda report. Retain real/synthetic provenance in IFCX as well as the native project and expose the marker throughout the Pile Plan tab. Source identities and mapping must survive native save/reopen.

## Verification and completion

RED→GREEN tests for native conversions and handoff failures; actual reader/readback checks; browser opening all three real apps in new tabs, displayed counts/totals/source marker, acknowledgement and downloads. Preserve the current model/CAD tests and build. One independent final review and one Important fix pass. Do not publish or overwrite original docs/app checkouts.
