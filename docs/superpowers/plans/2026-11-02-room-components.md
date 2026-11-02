# Room component associations implementation plan

> **For agentic workers:** Use superpowers:executing-plans inline, plus independent final review.

**Goal:** Connect all37 source rooms to nearby real components in IFCX and support bidirectional3D/CAD/calculation navigation.
**Architecture:** Offline deterministic curation from reviewed meshes and registered source room labels; explicit typed IFCX contexts; indexed viewer selection and reverse links.
**Tech Stack:** Python stdlib, Rust/serde_json, TypeScript/Three.js and existing native OCS.
**Spec:** ../specs/2026-11-02-room-components-design.md

## Global constraints
Preserve private originals, existing geometry/identities, read-only behavior and Studio imports. Derived context is not exact containment or new engineering approval. No push/deploy.

## Review focus
First-floor registration; doors allowing rays into adjacent spaces; shared large slabs; room selected with active cut/filter/isolation; reverse links to several rooms; stale curated source inputs; uploaded malformed contexts.

### Task1: Curate and package
- [x] Add failing geometry/registration tests, then deterministic section/ray and projected-surface helpers with positive evidence only.
- [x] Generate37 contexts with checked two-floor registration, explicit roles, source hashes and local focus bounds. Inspect2D plots against source/model geometry.
- [x] Add typed schema and new room-context IFCX document; verify current fingerprints and all references; regenerate without original private documents.

### Task2: Viewer and navigation
- [x] Write failing tests for associated selection, reversed shared rooms and context validation.
- [x] Add indexed room-links helpers and render controls. Scene highlight/frame/isolate consumes shared association sets, not fake room meshes or containment.
- [x] Calculation/room/CAD selection preserves identity, clears hiding filters and reveals3D. Existing physical selection remains unchanged.

### Task3: Verification
- [x] Run Rust release suite, Python curation, viewer suite/build; refresh WASM/assets/prepared startup.
- [x] Real browser: all37 context records, representative BG/first rooms, source calculation->3D->OCS->room, reverse shared component, focus/isolate and NL/EN/themes. Native selection acknowledgment required.
- [x] Independent review, verification documentation and local commit. Keep development server active; no public publication.

Completed locally: 37 room contexts,1186 associations,741 source components. All37 browser selections highlight actual geometry; native BP-21/BP-22 acknowledgments, shared-wall reverse navigation, room focus/isolation, filters/cuts, NL/EN and light/dark pass. Rust46, viewer151, Python10, TypeScript and production build pass. See ../../reference/room-components-verification.json. No push/deploy.

Ruling: automatic interior slice at floor+2.4m is a view setting. Active room associations also admit shared surfaces on other storeys, so removing the cut reveals the complete associated set. Explicit search/category filters still apply.
Ruling: approximation remains explicit; no invented IfcSpace volume or new numerical daylight/ventilation compliance is implied.
Review fixes: stale imported contexts disabled; nonfinite registration and annotation placements rejected; shared cross-storey surfaces preserved. All were tested RED->GREEN and independently rechecked.
