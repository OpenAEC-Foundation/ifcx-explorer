# IFCX Explorer — video reference

These screenshots are inspiration and source material for an English OpenAEC video about a connected building. The central idea is that one building, its elements and its spaces connect drawings, quantities, costs, planning and calculation outputs through IFCX.

The video creator has room to choose the story, selection of examples, order, pacing, narration and visual treatment. The earlier OpenAEC videos, with their mix of screenshots, short clips, text and animation, provide useful stylistic context. A length of around three minutes has been discussed as a rough indication.

## Possible story material

| Theme | Available images | What they could illustrate |
| --- | --- | --- |
| The connected building | 01-building.png | The whole reference building and its connected disciplines. |
| A foundation beam across disciplines | 02-foundation-beam.png through 06-beam-planning.png | The same beam in the model, a drawing, structural output, a cost estimate and a construction task. |
| A room and its performance | 07-room.png through 10-room-drawing.png | Classroom 7 in the model and drawing, connected to daylight and ventilation outputs. |
| Foundation context | 11-pile-plan.png | Optional example of the embedded Blueprint map with existing piles shown as quiet context. |

The beam and classroom offer two concrete ways into the connected-building idea. The images can be combined, omitted or supplemented with new clips as the story develops. Their file numbers are asset identifiers; they do not prescribe an editing order.

Files ending in -full.png provide more application context. The tighter views may be useful in compositions with text or animation. The gallery in index.html makes the available material easy to browse, and review.json contains observations about readability and possible framing.

## Reference facts

- Beam: Foundation beam 1; model ID `/elements/af985e46c47254ef82e212d9aaf52181`; drawing CP-21; source structural report `/structural/foundation-b1`.
- Cost reference: 2.1624 m³ × €450.00/m³ = €973.08. The complete illustrative estimate contains 2,703 items and totals €397,443.12.
- Planning reference: `/planning/work-8`, with its immediate predecessor visible. Filtering does not delete the other project tasks.
- Room: `/spaces/0.16`, Classroom 7, model area 51.11 m²; drawing BP-21. Ventilation source record 10 refers to this model room; it is not another room number.
- Source daylight/ventilation values retain the original report's areas, scope and rounding. The source areas and model areas differ slightly.
- Rates and schedule are demonstration assumptions. Structural and environmental reports show source outputs; the Explorer does not recompute or certify the design.
- Studio projects are imported snapshots. Edits in a Studio do not automatically update the IFCX source package; the current integration is based on imported snapshots.
- This is OpenAEC's reference vision based on evolving IFCX/IFC5 work, not a claim that all extensions are part of a finalized standard.

## Capture and review

Reproduce from the repository root with `node integrations/capture-video-reference.mjs`, setting PLAYWRIGHT_MODULE to the available Playwright module and STUDIO_BROWSER to Edge/Chromium. Serve the current viewer and prepared native studios first. Run this finite capture through the shared Windows build-slot runner. The script uses fresh English/light preferences and normal application selection and camera controls; it does not alter the user's browser settings or edit screenshot pixels.

OCS images use native device scale 1 because the pinned Iced build mis-scales its canvas at scale 2. Other images use device scale 2. The saved OCS files retain that native resolution. The optional Pile Plan image was refreshed separately on 9 November from the lower Explorer panel using `integrations/verify-pile-blueprint.mjs`.

See `review.json` for the final visual review, `report.json` for native selection checks, and the screenshot SHA-256 inventory for the exact reviewed files. The originals are preserved alongside this reference note for the video creator.
