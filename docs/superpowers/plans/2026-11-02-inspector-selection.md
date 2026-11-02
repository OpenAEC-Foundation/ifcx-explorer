# Inspector room connection and deselection

User requests: place reverse room links under Connected data as Room with the same zero/one/many interaction as Drawing; Escape and background click in the3D viewport clear selection. Reuse existing canonical room associations and native navigation; no package/schema/data change.

- Move physical-element reverse room links into the connections list, directly after Drawing; zero disabled, one direct, multiple explicit choices. Remove the redundant separate section. Preserve room's own component controls and stale-context notices; NL/EN and existing connection styles.
- Clear central selection/detail/report preferences and highlights/region marker; empty inspector, disabled focus/isolate, leave camera and filters. Exit isolation so deselection cannot hide the entire scene. Keep all tabs valid with no active node, including IFCX data fallback to project.
- Empty primary click clears; orbit/pan/right-click do not. Escape respects text editing, native iframe focus and open modal dialogs.
- Verify actual browser zero/one/many links, chosen room navigation, Escape, blank click, drag/right-click, isolation recovery, dialogs/typing and empty-state domains; TypeScript/build and existing targeted tests. UI-only change, no Rust/package rebuild or publication.

Completed locally. Browser verified 0/1/2 room connections, chosen room, Escape, blank click, orbit/right-click, typing/dialog preservation, empty Overzicht/IFCX-gegevens/Berekeningen/Ruimten and NL/EN. 18 targeted tests, TypeScript and production build passed. Reference package unchanged; no push/deployment.
