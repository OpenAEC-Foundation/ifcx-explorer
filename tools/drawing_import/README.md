# BP-21 private source curation

The public generator needs only the committed `crates/ifcx-reference/data/bp21.ifcx.gz`. Original PDF/DWG/IFC and all unrestricted intermediates remain outside Git and outside the package. Run this optional authoring pipeline only with the private source dossier. Python 3.12; `extract_tags.py` additionally needs `ifcopenshell==0.9.0.post1` (see `../building_import/requirements.txt`). Other modules use the standard library.

From the repository root, replace PRIVATE_WORK with an existing private scratch directory, and PRIVATE_DWG/PRIVATE_IFC with source paths. The filenames in PRIVATE_WORK are the assembler contract:

```text
cargo run -p ifcx-reference --example cad_source -- inspect PRIVATE_DWG PRIVATE_WORK/private-source.json
python tools/drawing_import/curate.py PRIVATE_WORK/private-source.json PRIVATE_WORK/private-plan.json
python tools/drawing_import/extract_tags.py PRIVATE_IFC PRIVATE_WORK/private-identities.json
cargo run --locked --manifest-path compat/bp21-import/Cargo.toml -- PRIVATE_WORK/private-plan.json PRIVATE_WORK/document-native.ifcx
cargo run -p ifcx-reference --example cad_source -- convert PRIVATE_WORK/private-plan.json PRIVATE_WORK/private-native.ifcx
python tools/drawing_import/assemble.py PRIVATE_WORK tools/drawing_import/paper_template.json PRIVATE_WORK/bp21.ifcx.gz
python -m unittest discover -s tools/drawing_import -p test_*.py
```

The older converter is used only to recover two explicitly diagnosed hatches; its other output does not replace the Document import. Keep both `.map.json` reports alongside the conversion output. The assembler fails on unhandled omitted source geometry, ambiguous registration or unsupported curves. Review the output/report before deliberately replacing the public seed and regenerating the package. Do not copy the private JSON snapshots into the repository.

The selected source viewport is ID 2, orthographic +Z at 1:50. Source clip intersections and insert family suffix select the floor plan, retaining recursive block/dimension dependencies and arrow blocks. Separate 3D/legend views and title block are excluded. The source report records exact clip bounds and original DWG SHA-256.

Shared authoring IDs establish occurrence identity, excluding duplicate IDs. Reusable block definitions never claim an occurrence's physical identity. Seventeen unique SystemPanel placement controls establish the source-mm → IFC-m transform, with a noncollinearity and 0.01 mm residual requirement. Dimensions retain native witnesses, value and override; grid links use exact axis coordinates, and physical links require a unique witness point on an identity-linked source wall line. No nearest-object matching.

All 587 missing source splines retain original curve metadata and get an adaptive sampled display polyline (0.05 mm chord criterion, not a certified Hausdorff bound). Two recovered hatches use explicit 0.25 mm join tolerance. Font names remain metadata while display styles use Arial. Original conversion diagnostics remain in the IFCX report even after explicit geometry recovery. See `docs/reference/ground-drawing.md` for measured coverage and limits.

Output JSON is canonical in assembly order and gzip uses `mtime=0`. Exact regeneration also depends on the committed Cargo pins and private snapshot ordering; a platform/toolchain change requires comparison, not an assumed identical result. The public Rust generator is independently tested for repeatability from the committed seeds.


`crates/ifcx-reference/data/bp21-bindings.json` is a separate reviewed pairing of the drawing seed SHA-256 and 398 semantic model fingerprints. It is deliberately NOT rewritten by assembly or generation. A changed source/model pair requires checking registration controls, revision/identity correspondence and relevant geometry before deliberately recording a new baseline. The generator rejects changed or missing linked objects and mismatching drawing seed with `BP21_MODEL_REVISION`; regenerating alone cannot approve a changed model. The source checksum/revision in `assemble.py` are fixed for this dossier; a different source must have those provenance facts checked and updated explicitly.


## Compact demonstration profile

The full curated seeds above remain unchanged. `compact.py` produces a separate deterministic source selection using the profiles in `crates/ifcx-reference/data/demo/profiles.json`. `compact_document(document, profile)` returns the document and the complete selection/text-edit report. Input is the original full BP21/PP21/CP21/BDS21 seed, or the separately archived BP22/BP23 curated source. BP23 is curated with `curate_document(document, suffix='Plattegrond Dak Nieuw UITVOERING')`, then the existing native export and `assemble_sheet(..., 'bp23', ...)` route; the assembler metadata contains only its main viewport. Two unsupported splines are explicitly recovered, no omitted source shape is silently accepted.

Profiles keep PP3, CP4/5/6/7 and BDS2/3/5; BP21/22/23 keep2. Native child ownership numbering and dependencies must remain complete. Only direct annotations may move; nested block/dimension text provides collision obstacles. Every retained native geometry/measurement/link is compared with the original in `test_compact.py`, except declared paper changes and audited text-only placement edits.

Compact seeds have separate reviewed model/room baselines. `review_source_drawings` creates new review files and refuses overwriting; normal generation must reject changed seeds or model/room facts. Source authoring changes require explicit review, not regeneration to bless new fingerprints. The archived original ZIP must never be copied into viewer public assets or included in the default package. See `docs/reference/connected-drawings.md` for the publication and archive paths.
