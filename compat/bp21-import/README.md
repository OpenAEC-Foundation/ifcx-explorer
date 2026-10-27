# BP-21 native authoring import

Private-use CLI for a curated CAD document snapshot, not a runtime dependency of the public generator. Run from the repository root:

```text
cargo run --locked --manifest-path compat/bp21-import/Cargo.toml -- PRIVATE_WORK/private-plan.json PRIVATE_WORK/document-native.ifcx
```

Exports native IFCX through the same typed OpenCADDocument API used by the new IFCCAD Explorer route, with stable OpenAEC header metadata. Writes an accompanying `.map.json` with source handle → IFCX identity and all conversion losses. `tools/drawing_import/assemble.py` explicitly recovers omitted geometry and adds checked semantic links; this raw export is not the public seed.

OpenCADDocument is vendored at `8e2d60952880066365caba6597762f89999400dd` plus the already published typed API patch; see `../../vendor/opencaddocument/NOTICE.md`. The independent lockfile pins native IFCCAD `14e6562` and acadrust `68530d9`. It is separate from the workspace's older authoring codec to avoid silently changing that pin. No external source repository is modified. Source/output snapshots remain private and must not be committed.
