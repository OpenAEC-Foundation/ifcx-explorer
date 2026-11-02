# Beatrix structural output

Approved scope: inventory the dossier, remove the retired entrance calculation from the building package and develop one identifiable Beatrix component. The Explorer displays source output; it does not become a solver or model editor.

## Approach

The user chose a lightweight calculation-output view over embedding the unpublished Structural/FEM applications or adding general package writeback. Begin with one source-backed component before expanding the inventory.

Selected component: foundation beam 1, XFEM4U 2024.3.02, calculation 5.2, 29 November 2023. Appendix A PDF pages 6-10,12,15-17,20-21,29,33-35 contain geometry, section, loading and output. CB-21 section 5.2 and CP-21 foundation plan provide context. Original files remain private.

The IFC beam /elements/af985e46c47254ef82e212d9aaf52181 has section 400x600 mm. Its three source spring-support positions map exactly to three source pile centres using x=0.670+X/1000, y=-41.230+Y/1000. This is a documented local XY correspondence, not a site-wide or NAP registration. The analytical length is 8510 mm; physical mesh extent is 9010 mm. Preserve and display both; never move geometry or imply result equivalence.

## Data and interface

Add an experimental openaec::structuralReport record to IFCX with typed element/member/drawing/support references, program/date/pages, section/material, three line-load records, two ULS combinations, spring supports, selected force and displacement samples, and the five published bending-design rows. Include explicit coverage limits: only one member of the coupled foundation model; source outputs, no reanalysis; no complete crack/shear/torsion judgement. Preserve the torsion reinforcement warning from page 34. Never manufacture a unity check or a global pass status.

Following user feedback, one Calculations panel shows the report, an accessible longitudinal support/load schematic, selectable building/pile references, source result tables, and a CP-21 drawing action through the existing model-to-drawing route. Diagram is schematic, no invented moment curve. Select via existing shared object identities. Dutch/English and Blueprint themes follow the host. Unknown/unrelated elements must not appear to have this calculation.

Retire analysis/entrance.ifcx, the entrance source checks/results/profiles/loads and its source-register entry from the current building package. Keep historical internal codec fixtures and the full drawing archive; they are not public example choices. Keep all 2848 physical building objects, all native Studio assets, six drawings and unrelated illustrative weight formulas.

## Verification

Rust tests: package validity, no retired source nodes, 3 exact support correspondences, 9010/8510 difference retained, source numeric anchors, all 2848 objects unchanged. Viewer: consumed report validation rejects malformed/nonfinite/incorrect references, escaping, translations and native selection/drawing routes. Regenerate the deterministic reference ZIP and prepared startup, run Rust/Python/viewer/build checks and inspect a real browser. No push or public deployment in this task.
