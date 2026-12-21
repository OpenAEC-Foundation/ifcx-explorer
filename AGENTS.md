# IFCX reference project

This repository owns the reference building, project-package profile, linked domain examples, viewer and Studio handoffs. The reusable IFCX parser/model comes from `OpenAEC-Foundation/ifcx` as a pinned external Cargo dependency. Do not copy or fork that core here.

Preserve original private dossiers and external Studio repositories. Only curated technical example data belongs in this repository. Mark synthetic capacities, costs and planning explicitly. CPT model registration is indicative until independently checked.

Run reference tests with cargo test --workspace, Python curation tests, and viewer tests/build. Build browser assets with wasm-pack then viewer prepare:assets. Native Studio end-to-end verification is described in integrations/README.md. Never claim success from opening an app homepage: native import/readback acknowledgement is required.

Use viewer5173, Planner5177, Calc5175 and Pile5176. Keep the user's separate server5174 intact. Preserve other working copies. No automatic public publication or writeback to IFCX.
