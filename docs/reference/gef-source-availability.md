# GEF source availability

Read-only dossier inspection on 2026-11-06 found six original files under the private dossier's `36 21-08-2024 stukken naar aannemer Van Driel/Sonderingen` directory: 0313_1.GEF through 0313_6.GEF. All are GEF 1.0 ASCII files; five declare 1151 scans and file 2 declares 1226. They total about 0.53 MB. Original files remain private and unchanged.

All six contain penetration length (quantity code 1), cone resistance (2), local sleeve friction (3), corrected depth (11), inclination (8) and friction ratio (4). Void values are declared as 9999. No XYID header is present in any of them. Source ZID heights are respectively -1.82, -1.86, -2.03, +1.94, -1.93 and -2.00 m; the exceptional positive value for sounding 4 remains a source discrepancy to check, not a value to silently correct.

The current IFCX example already contains the six curated numerical profiles, through building_import and ground/foundation.ifcx. See building-sources.md and studio-integration-recon.md. Their real measurements are distinct from indicative model placement and the explicitly synthetic bearing-capacity matrix used by Pile Plan. Available GEF measurements are not a recovered pile-capacity advice and do not by themselves establish a validated bearing-capacity calculation or model registration.

This inspection changes no CPT data, positions, loads or capacities and does not add the raw GEF documents to the repository or public package.
