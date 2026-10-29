# Publication handoff

Prepare a hosting-independent static website artifact and Dutch handoff for a colleague who will implement the website workflow and TransIP DNS. No live deployment, DNS changes, credentials or provider choice. The source repository remains private.

Implementation choice under the user's explicit preparation request: a release command builds the existing WASM/viewer, copies only checksummed runtime inventories into fresh staging, emits a website archive, content hashes and a readiness report. Local development public files and env settings are excluded. A visible licence/source supplement accompanies the site. Known unresolved attribution/source-delivery requirements remain explicit release gates; preparing an artifact never falsely marks it approved for public distribution.

Alternative of uploading existing dist is rejected because it is stale and contains an unreferenced248MB OCS runtime. Provider-specific deployment is left to the colleague as requested. Root of a dedicated hostname is the supported path because package/CAD URLs currently assume it. Build-time fast model projection is deferred.
