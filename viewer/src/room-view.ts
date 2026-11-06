import type { Project } from "./project";
import { referenceLabel } from "./reference-label";
import { roomContext, roomContextStale, roomsForElement } from "./room-links";
import { getLanguage } from "./i18n/language";
const h = (v: unknown) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
const t = (nl: string, en: string) => (getLanguage() === "nl" ? nl : en);
const roles: Record<string, [string, string]> = {
  wall: ["Wand", "Wall"],
  door: ["Deur", "Door"],
  window: ["Raam", "Window"],
  glazing: ["Beglazing", "Glazing"],
  frame: ["Kader / stijl", "Frame / mullion"],
  facade: ["Gevelpaneel", "Facade panel"],
  floor: ["Vloer · gedeeld", "Floor · shared"],
  ceiling: ["Bovenzijde · gedeeld", "Overhead surface · shared"],
};
export function renderRoomConnections(p: Project, selected: string): string {
  if (roomContextStale(p, selected))
    return `<section class="room-connections"><h3>${t("Ruimtekoppelingen verouderd", "Room associations outdated")}</h3><p class="small muted">${t("Brongegevens zijn gewijzigd. Leid de koppelingen opnieuw af voordat ze weer voor 3D-selectie worden gebruikt.", "Source data changed. Rebuild the associations before using them for 3D selection again.")}</p></section>`;
  const c = roomContext(p, selected);
  if (c)
    return `<section class="room-connections"><h3>${t("Ruimte in het gebouw", "Room in the building")}</h3><p class="small muted">${t("Het gekleurde ruimtevlak is een afgeleide markering. Gedeelde vloeren blijven neutraal; de oppervlakte in het register is een bronwaarde.", "The colored room surface is a derived display marker. Shared floors stay neutral; the register area is a source value.")}</p><span class="status derived">${t("Afgeleide koppelingen", "Derived associations")}</span><p class="small muted">${t("Omliggende onderdelen uit de brongeometrie; wanden en vloeren kunnen bij meerdere ruimten horen. De ruimteweergave gebruikt een snede; zet die uit om ook de bovenzijde te zien.", "Nearby components from source geometry; walls and floors may be associated with several rooms. The room view uses a horizontal cut; remove the cut to see overhead surfaces too.")}</p><button data-show-room="${h(selected)}">${t("Toon ruimte in 3D", "Show room in 3D")} ↗</button><details><summary>${t("Gekoppelde bouwdelen", "Associated components")} (${c.members.length})</summary><div class="room-member-list">${c.members.map((m) => `<button data-select="${h(m.element)}"><small>${h(t(...roles[m.role]))}</small><span>${h(referenceLabel(p, p.nodes[m.element]))}</span></button>`).join("")}</div></details></section>`;
  return "";
}

/** Same zero/one/many interaction as the drawing connection. */
export function renderRoomLink(p: Project, selected: string): string {
  const rooms = p.nodes[selected]?.attributes["openaec::space"]
    ? []
    : roomsForElement(p, selected);
  if (rooms.length < 2)
    return `<button data-room-connection data-room-view="${h(rooms[0]?.path ?? "")}" ${rooms.length ? "" : "disabled"}><span>${t("Ruimte", "Room")}</span><b>${rooms.length}</b><span>↗</span></button>`;
  return `<details class="connection-choices" data-room-connection><summary><span>${t("Ruimte", "Room")}</span><b>${rooms.length}</b><span>⌄</span></summary><div>${rooms.map((n) => `<button data-room-view="${h(n.path)}">${h(referenceLabel(p, n))} ↗</button>`).join("")}</div></details>`;
}
