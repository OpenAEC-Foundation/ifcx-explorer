# Existing pile context in Pile Plan Studio

Approved scope:35 existing IFCX piles must be visible and selectable in the embedded native Pile Plan Studio. Show status existing, design load unknown and resistance unknown. Preserve the36 planned load points and all current synthetic capacity/assignment/optimization behavior.

Design: represent existing geometry as namespaced contextual IfcPile external references in the existing IFCPP5 metadata, preserved by the native Rust reader/writer. Do not introduce zero loads or fictitious capacities. Derive plan position only from the existing IFC mesh bounds in metres converted to mm, recording that derivation. The native viewer reads this context, draws distinct selectable markers, fits bounds and shows unknown values. Existing IDs use the original model path; foreground model links select native context. Native UI patch remains declared and distributable with corresponding source.

Execute inline with existing worktree, TDD and one final review. No public deployment.

- [x] Adapter/context tests:all35 unique existing identities, source geometry/units, unknown null values and36 unchanged engineering inputs; stable model-to-context selection.
- [x] Native presentation parser/layer: NL/EN, distinct legend/markers, selected details, full bounds and runtime selection; IFCPP read/write roundtrip persists all context without changing calculations.
- [x] Rebuild only Pile UI, retain verified native WASM, update reviewed patch, vendored runtime and matching source payload/evidence.
- [x] Browser verification:35 context markers, selected source pile highlighted, explicit unknown values, planned pile selection still works; export/reopen preserves context and36 assignments.
- [x] Focused tests/types/build/source/publication checks, document and commit; expose locally.

Browser verification passed all35 existing/native selected/unknown/source identity plus new load-point click and second-app export/reopen; native parser/interaction22 tests pass. Reviewed native UI patch shipped with hash-verified source update; Rust/dependencies/WASM unchanged. Final publication build remains a final execution gate after commit.
