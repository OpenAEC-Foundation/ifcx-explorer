# Connected structural drawing set

Approved user choice: add PP-21, CP-21 and BDS-21 as complete technical drawing sheets with original dimensions, text, hatches, symbols and available proven links to the model. BP-22 stays a later extension. Continue native OpenCADDocument/IFCCAD → embedded Open CAD Studio; no raster/PDF substitution.

## Approaches
Bulk importing more similar floor plans increases coverage but demonstrates fewer new relationships. User approved a connected pile/structure/sections set. A post-alpha format migration is a separate later undertaking. Keep the working alpha package and Studio handoffs.

## Scope and representation
Retain all Model-space source technical content, recursively required block/dimension/arrow definitions, and every non-default source paper viewport: PP-21 has 2, CP-21 has14, BDS-21 has5. Originals, source title blocks, personal/contact metadata and unrestricted private snapshots stay outside Git. Rebuild paper media around the technical viewports with original individual scales/arrangement, a new OpenAEC title block and source/test notices. Include technical legends, details and isometric drawings; source text is historical information, not a new approval. Explicitly recover supported omitted geometry; do not silently drop unsupported source entities. Font substitutions and approximation tolerances stay visible in provenance.

Use unique CAD roots /cad/d7, /cad/d8, /cad/d9, with independent schema/import IDs. Preserve all original linear/angular dimensions with correct units and witnesses. Identity links use only unique shared authoring IDs for occurrences, never block definitions. Dimension geometric witnesses only where independently proved. Sections carry identity-based model links without claiming an unverified 3D plane registration. PP-21 source load numbers map to the existing 36 curated physical piles and their Pile Plan inputs; 35 existing piles retain existing status. Synthetic capacities and indicative CPT placement stay clearly marked. Existing quantities/planning/cost/check links are reached through the same physical identities, no fabricated engineering associations.

Native sessions are created lazily per rich sheet and remain cached while switching: keep drawings, editing/zoom/layout state and current-document selection separate. Late worker or selection events from inactive sheets/projects must be ignored. The existing BP-21 and three Studio launch routes remain working. Show sheet-specific source scope, view counts, units and supported links.

## Validation
Python curation tests and complete source/entity inventory, native import validation, deterministic generation and reviewed seed/model binding checks; Rust tests over every generated new sheet and changed-model rejection; viewer tests for layouts, sheet isolation and stale async events. Real browser opens all four rich sheets, checks both directions of known model bindings and retained sessions/layouts, no uncaught app errors. Inspect source PDF and final paper/model renderings. Source originals stay outside Git. One independent final review, one Important fix pass, then update local live demo and private repository.
