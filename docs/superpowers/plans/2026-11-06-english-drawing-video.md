# English drawing video preparation

Goal: English text throughout the six curated CAD sheets, readable room labels, original technical facts and model links preserved. User explicitly requested this for the video.

Use a deterministic presentation step after reviewed native drawing seeds are enriched, before package sealing. Keep seeds, reviewed bindings, original archives and all original private files untouched. Translate only known CAD text runs and drawing titles from a reviewed exact-match catalogue. Preserve the original text in demo-edit metadata. Keep technical marks, dimensions, reinforcement quantities, geometry, ownership and all links unchanged. Room-label reflow widens MTEXT and explicitly stacks the separate linked labels; no source text is silently dropped.

- [x] Add focused failing tests for translation, original text retention, link/dimension preservation and room-label spacing.
- [x] Implement `english_drawings.rs` with catalogue in `data/demo/english-text.json`; invoke it after source drawing enrichment.
- [x] Verify unchanged non-text CAD fields and unchanged source seeds, regenerate example files and ZIP, prepare browser startup data.
- [x] Verify native CAD import/selection and visually inspect the English beam/room shots. Run suitable Rust tests, viewer checks and production build through the shared build slot.
- [x] Document GEF availability and current upstream CalcSheet web/embed findings. Preserve the prior decision to wait for supported read-only integration; a homepage iframe is insufficient.

No public deployment, no private original files copied, no invented engineering calculations. CalcSheet and GEF discovery are independent read-only work.

Completed locally: all 30 Rust reference tests passed, 17 focused viewer/Studio tests passed, production TypeScript/Vite build passed, generated ZIP validates with zero warnings, native OCS beam/room imports and selections passed and the English captures were visually inspected. Independent review found no blocking issue. The minor label/title-only recovery observation is covered by the unchanged committed source seeds; edited visible MText retains original content and placement in each generated drawing. No public deployment or raw private files were added.
