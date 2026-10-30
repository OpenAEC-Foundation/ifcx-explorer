# Public source delivery implementation plan

Goal: Ship source corresponding to the actual static website, available from the same website without access to private repositories.
Architecture: A fixed, checksummed native source/dependency archive plus a build-time snapshot of the current reference sources. The site builder stages the combined source download and verifies source/runtime fingerprints. No deployment or original dossier publication.

User-approved design: downloadable source package alongside website, necessary code, changes, licences and build instructions. Follow existing Node/Python/tar publication tooling; reuse isolated cad-workspace.

Constraints: Preserve runtime assets, other worktrees and private source dossier. Include exact local patches and receiver. No Git credentials, .git, env files, installed caches, private originals. Native dependencies may use different versions; keep separate Cargo vendor configurations. Unverified coverage keeps the publication gate blocked.

- [ ] Inventory all distributed runtimes and necessary source; assemble pinned upstream trees, patches, required libraries and build configuration. Exclude the unused Explorer compatibility WASM from publication if its exact source cannot be established; retain it locally for existing tests.
- [ ] Add source bundle builder/verifier and regression tests: missing source, tampered chunks, changed runtime/pin/patch, unsafe paths fail closed. Generate per-file inventory and provenance. Include source download in website legal page and release hashes.
- [ ] Extract into a clean directory; verify source and dependencies against pins/locks and actual builds where available. Run publication build, viewer suite, archive verification, source check. Resolve corresponding-source only with evidence. Document size, prerequisites and any remaining blockers; commit/integrate authorized changes after review.

Review focus: different same-version Git dependencies; missing generated build inputs; ignored native changes; secret/private data leakage; stale source approval after runtime changes.
