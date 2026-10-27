# OpenCADDocument source

Source: https://github.com/HakanSeven12/opencaddocument
Commit: `8e2d60952880066365caba6597762f89999400dd`
License: MPL-2.0, included in `LICENSE`.

Includes upstream `src/` and `Cargo.toml`, plus the typed IFCCAD API patch already bundled with the Explorer Document route under `viewer/vendor/ocs/document-source`. The identical patch is recorded here as `typed-api.patch`; its new typed API regression test is in `tests/typed_ifccad.rs`. No other source changes. The patch exposes native IFCCAD import/export and entity mappings instead of a DXF intermediary. Used only by the separate `compat/bp21-import` authoring utility.

Native dependencies are pinned in that utility's Cargo.lock. Runtime viewer assets are prebuilt and have their own source declarations in `viewer/vendor/ocs/manifest.json`; compiling this helper does not rebuild those assets.
