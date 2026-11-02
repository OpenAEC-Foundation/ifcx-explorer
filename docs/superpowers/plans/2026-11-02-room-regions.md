# Room display regions and neutral shared floors

The user reports that shared floor highlighting obscures the actual room, especially corridor0.03, and requests this be corrected for all37 rooms. Source area137.23m² is confirmed in its linked CAD label; corridor0.20 is30.54m². Source area is retained and labelled as such, not independently measured from this display aid. Per-element room links already come from the same canonical associations and remain intact.

Fix: derive an indicative floor-grid display partition from floor surfaces, wall/door barriers and all registered room anchors. Store a compact optional displayRegion in each existing IFCX spaceContext. This is a view marker, not a new IfcSpace mesh, surveyed boundary, replacement source area, physical slab split or recalculation. Shared floor/ceiling members stay associated and selectable but neutral during room highlighting. Physical floor selection retains full-element highlighting. Render one cached lightweight surface marker for the active room; frame its extent. Preserve bidirectional links, OCS, source areas and all real geometry.

- [x] RED tests: bent corridor is not a whole shared slab; barriers and multiple seeds; shared surfaces neutral; source area unchanged; malformed region bounds/runs rejected.
- [x] Offline deterministic region partition, all37 nonempty, source hashes and visual inspection; compact row runs and optional IFCX profile field. Keep original inputs private.
- [x] Room marker rendering/cache/disposal/theme, separate semantic association vs highlight sets, source-area captions and frame behavior. No new BIM editing.
- [x] Regenerate/revalidate package and prepared startup; Python, Rust release, viewer suite/build; browserall37, corridor0.03, source-area labels, reverse room links and native OCS. Independent review; local commit, no push/deploy.

Review focus: floor voids/exterior leakage; nearest label snapping across barriers; shared large floors; stale contexts; finite bounded uploaded grid data; Z-fighting; partial storey filters; source area being confused with derived display area.

Completed locally: all37 rooms have compact display regions; shared floor/ceiling selection semantics retained but not colored wholesale during room selection. Source areas explicitly identified;137.23m²/30.54m² confirmed in CAD annotations. Higher room camera shows corridor region. Full partition dependency closure2924 source nodes. Marker filters/source staleness and uploaded run validation tested; independent review fixes verified. Rust46,viewer154,Python14,production build and native browser routes passed. See ../../reference/room-regions-verification.json. No push/deploy.
