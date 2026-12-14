import type { Project, Node } from "./project";
import { referenceLabel } from "./reference-label";
import { drawingTargets, projectIndex } from "./project";
import { getLanguage, getLocale } from "./i18n/language";
export type EnvironmentalKind = "daylight" | "ventilation";
type Row = Record<string, any>;
export type EnvironmentalReport = Row & {
  kind: EnvironmentalKind;
  room?: string;
  sourceNumber: string;
  sourceName: string;
  areaM2: number;
};
const fail = (): never => {
  throw new Error("Ongeldige viewer-invoer: environmentalReport");
};
const obj = (v: any): Row =>
  !v || typeof v !== "object" || Array.isArray(v) ? fail() : v;
const text = (v: any) =>
  typeof v === "string" && v.length <= 4000 ? v : fail();
const num = (v: any, min = 0) =>
  typeof v === "number" && Number.isFinite(v) && v >= min ? v : fail();
const integer = (v: any, min = 1) =>
  Number.isSafeInteger(v) && v >= min ? v : fail();
const ref = (p: Project, v: any, kind: string) =>
  typeof v === "string" && p.nodes[v]?.attributes[kind] ? v : fail();
export function validateEnvironmentalReport(
  p: Project,
  path: string,
  value: any,
): asserts value is EnvironmentalReport {
  const r = obj(value);
  if (
    r.version !== 1 ||
    r.status !== "source-output" ||
    !["daylight", "ventilation"].includes(r.kind)
  )
    fail();
  for (const key of ["sourceNumber", "sourceName", "noteNl", "noteEn"])
    text(r[key]);
  if (
    !r.sourceNumber ||
    !r.sourceName ||
    typeof r.date !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(r.date)
  )
    fail();
  num(r.areaM2, Number.MIN_VALUE);
  integer(r.page);
  ref(p, r.source, "openaec::source");
  ref(p, r.storey, "openaec::spatial");
  if (!p.nodes[r.source].attributes["openaec::source"].pages.includes(r.page))
    fail();
  if (
    ![
      "number-correspondence",
      "renumbered-correspondence",
      "review-required",
      "unmapped",
    ].includes(r.mappingStatus)
  )
    fail();
  const links = projectIndex(p).outgoing.get(path) ?? [];
  if (r.room !== undefined) {
    ref(p, r.room, "openaec::space");
    if (
      r.mappingStatus === "unmapped" ||
      p.nodes[r.room].attributes["openaec::space"].storey !== r.storey ||
      !links.some(
        (l) => l.target === r.room && l.relation === "reports",
      )
    )
      fail();
  } else if (
    r.mappingStatus !== "unmapped" ||
    links.some((l) => l.relation === "reports")
  )
    fail();
  if (r.kind === "daylight") {
    num(r.requiredM2);
    num(r.equivalentM2);
    if (r.sourceVerdict !== "voldoet") fail();
    if (
      !Array.isArray(r.windows) ||
      !r.windows.length ||
      r.windows.length > 200
    )
      fail();
    for (const v of r.windows) {
      const w = obj(v);
      integer(w.count);
      text(w.label);
      for (const k of ["bM", "hM", "adM2", "cu", "cb", "aeM2"]) num(w[k]);
    }
  } else {
    text(r.sourceUse);
    num(r.minPersons);
    num(r.requiredFlowDm3S);
    if (r.persons !== undefined) integer(r.persons, 0);
  }
}
export function validateVentilationBalance(p: Project, value: any): void {
  const r = obj(value);
  if (
    r.version !== 1 ||
    typeof r.date !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(r.date)
  )
    fail();
  ref(p, r.source, "openaec::source");
  if (!Array.isArray(r.floors) || !r.floors.length || r.floors.length > 100)
    fail();
  const seen = new Set();
  for (const v of r.floors) {
    const f = obj(v);
    ref(p, f.storey, "openaec::spatial");
    integer(f.page);
    num(f.sourceTotalDm3S);
    if (
      seen.has(f.storey) ||
      !p.nodes[r.source].attributes["openaec::source"].pages.includes(f.page)
    )
      fail();
    seen.add(f.storey);
  }
}
const h = (v: unknown) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
const f = (v: unknown) =>
  typeof v === "number"
    ? v.toLocaleString(getLocale(), { maximumFractionDigits: 4 })
    : "—";
const t = (nl: string, en: string) => (getLanguage() === "nl" ? nl : en);
const names: Record<string, string> = {
  Conciërge: "Caretaker",
  Kleuteropvang: "Kindergarten",
  "Groepruimte 6": "Classroom 6",
  "Groepsruimte 6": "Classroom 6",
  "Groepsruimte 7": "Classroom 7",
  "Groepsruimte 13": "Classroom 13",
  "Groepsruimte 15": "Classroom 15",
  "Groepruimte 14": "Classroom 14",
  "Groepsruimte 14": "Classroom 14",
  Leerplein: "Learning plaza",
  Kantoor: "Office",
  Directie: "Head office",
  Tochtportaal: "Entrance lobby",
  Gang: "Corridor",
  "voorportaal/toiletten": "Lobby / toilets",
  "voorportaal/toilet": "Lobby / toilet",
  Bergruimte: "Storage",
  Berging: "Storage",
  Trappenhuis: "Stairwell",
  "Technische ruimte": "Technical room",
  "CV ruimte": "Heating room",
  raam: "Window",
  "raam groot": "Large window",
  "raam klein": "Small window",
  "uitz. raam": "Opening window",
  "uiz. raam": "Opening window",
  Deurglas: "Door glazing",
  Onderwijsfunctie: "Education",
  Kantoorfunctie: "Office",
  "Overige gebruiksfunctie": "Other use",
  Bijeenkomstfunctie: "Assembly",
};
const name = (s: string) => (getLanguage() === "en" ? (names[s] ?? s) : s);
export function environmentalReports(
  p: Project,
  kind?: EnvironmentalKind,
): Node[] {
  return Object.values(p.nodes).filter(
    (n) =>
      n.attributes["openaec::environmentalReport"] &&
      (!kind || n.attributes["openaec::environmentalReport"].kind === kind),
  );
}
export function renderEnvironmentalReports(
  p: Project,
  kind: EnvironmentalKind,
  selected: string,
  preferred?: string,
): string {
  const reports = environmentalReports(p, kind);
  const explicit = reports.find((n) => n.path === preferred);
  const chosen =
    explicit &&
    (!explicit.attributes["openaec::environmentalReport"].room ||
      explicit.attributes["openaec::environmentalReport"].room === selected)
      ? explicit
      : reports.find(
          (n) => n.attributes["openaec::environmentalReport"].room === selected,
        );
  const title =
    kind === "daylight"
      ? t("Daglicht", "Daylight")
      : t("Ventilatie", "Ventilation");
  const ground = (s: string) =>
    s === "/storeys/ground"
      ? t("Begane grond", "Ground floor")
      : s === "/storeys/first"
        ? t("Eerste verdieping", "First floor")
        : (p.nodes[s]?.attributes["openaec::label"] ?? s);
  const balance = Object.values(p.nodes).find(
    (n) => n.attributes["openaec::ventilationBalance"],
  )?.attributes["openaec::ventilationBalance"];
  let html = `<section class="environmental-report" data-environmental-kind="${kind}"><div class="domain-heading"><h2>${title}</h2><span class="status derived">${t("Bronuitvoer", "Source output")}</span></div><p class="muted small">${kind === "daylight" ? t("Equivalente daglichtoppervlakte en raamgroepen per ruimte. De bronbeoordeling blijft herkenbaar als bronresultaat.", "Equivalent daylight area and window groups by room. The original assessment remains identified as a source result.") : t("Benodigde ventilatie per ruimte. Dit is geen meting of bewijs van de geleverde installatiecapaciteit.", "Required ventilation by room. This is not a measurement or proof of delivered installation capacity.")}</p>`;
  if (kind === "ventilation" && balance)
    html += `<div class="structural-summary">${balance.floors.map((v: Row) => `<div><small>${h(ground(v.storey))} · ${t("brontotaal benodigd", "source total required")}</small><strong>${f(v.sourceTotalDm3S)} dm³/s</strong></div>`).join("")}</div>`;
  const prefix = html;
  html = "";
  html += `<div class="table-wrap"><table class="environmental-index"><thead><tr><th>${t("Bronruimte", "Source room")}</th><th>${t("Verdieping", "Floor")}</th><th>${kind === "daylight" ? t("Daglicht Ae / benodigd", "Daylight Ae / required") : t("Benodigd debiet", "Required airflow")}</th><th>${t("Koppeling", "Link")}</th></tr></thead><tbody>${reports
    .map((n) => {
      const r = n.attributes["openaec::environmentalReport"];
      const active = n === chosen;
      return `<tr class="${active ? "selected-row" : ""}"><td><button data-environmental-report="${h(n.path)}" aria-current="${active}">${h(r.sourceNumber)} · ${h(name(r.sourceName))}</button></td><td>${h(ground(r.storey))}</td><td>${kind === "daylight" ? `${f(r.equivalentM2)} / ${f(r.requiredM2)} m²` : `${f(r.requiredFlowDm3S)} dm³/s`}</td><td>${r.room ? h(p.nodes[r.room].attributes["openaec::space"].number) : t("Nog niet gekoppeld", "Not yet linked")}</td></tr>`;
    })
    .join("")}</tbody></table></div>`;
  const overview = html;
  html = prefix;
  if (!chosen)
    return (
      html +
      overview +
      `<p class="muted">${t("Kies een ruimte om invoer, resultaat en tekeningskoppeling te bekijken.", "Choose a room to inspect inputs, output and drawing links.")}</p></section>`
    );
  const r = chosen.attributes["openaec::environmentalReport"];
  const room = r.room ? p.nodes[r.room] : undefined;
  const area = room?.attributes["openaec::space"].areaM2;
  const number = room?.attributes["openaec::space"].number;
  const sourceHeading = `${r.sourceNumber} · ${name(r.sourceName)}`;
  const modelHeading =
    room && number
      ? referenceLabel(p, room).startsWith(number + " · ")
        ? referenceLabel(p, room)
        : `${number} · ${name(r.sourceName)}`
      : sourceHeading;
  const target = r.room ? drawingTargets(p, r.room) : [];
  html += `<article class="environmental-detail" data-environmental-detail="${h(chosen.path)}"><h3>${h(modelHeading)}</h3><p class="small muted environmental-source-record">${t("Bronrecord", "Source record")}: ${h(sourceHeading)}</p><p class="small muted">${h(p.nodes[r.source].attributes["openaec::source"].document)} · ${h(r.date)} · ${t("pagina", "page")} ${f(r.page)} · ${t("Overgenomen bronuitvoer", "Recorded source output")}</p><div class="structural-actions">${room ? `<button data-select="${h(r.room)}">${t("Ruimte", "Room")} ${h(room.attributes["openaec::space"].number)}</button>` : ""}${room ? `<button data-show-room="${h(r.room)}">${t("Toon in 3D", "Show in 3D")} ↗</button>` : ""}${target.map((d) => `<button data-drawing-sheet="${h(d.sheet)}">${t("Toon op tekening", "Show in drawing")} ↗</button>`).join("")}</div>`;
  if (r.mappingStatus === "review-required" || r.mappingStatus === "unmapped")
    html += `<p class="environmental-note">${h(getLanguage() === "nl" ? r.noteNl : r.noteEn)}</p>`;
  html += `<div class="structural-summary"><div><small>${t("Oppervlakte in berekening", "Area in calculation")}</small><strong>${f(r.areaM2)} m²</strong></div><div><small>${t("Huidige ruimte", "Current room")}</small><strong>${f(area)} ${area !== undefined ? "m²" : ""}</strong></div>`;
  if (kind === "daylight") {
    html += `<div><small>${t("Equivalent daglicht Ae", "Equivalent daylight Ae")}</small><strong>${f(r.equivalentM2)} m²</strong></div><div><small>${t("Benodigd Aben · bron", "Required Aben · source")}</small><strong>${f(r.requiredM2)} m²</strong></div></div><p><span class="status derived">${t("Bronoordeel: voldoet", "Source assessment: passes")}</span> <span class="small muted">${t("Geen nieuwe toets op de huidige ruimtegeometrie.", "No new assessment of the current room geometry.")}</span></p><details><summary>${t("Raamgroepen en broninvoer", "Window groups and source inputs")}</summary><p class="small muted">${t("Bronmethode: Bouwbesluit §3.11.1 / NEN 2057; 5% vloeroppervlakte; LTA 0,7; CLTA 1,0. Bron noemt ook 0,5 m². Deelwaarden en totaal zijn afzonderlijk overgenomen. Raamgroepen zijn nog niet gekoppeld aan individuele IFC-ramen.", "Source method: Bouwbesluit §3.11.1 / NEN 2057; 5% floor area; LTA 0.7; CLTA 1.0. Source also states 0.5 m². Components and total are transcribed separately. Window groups are not yet linked to individual IFC windows.")}</p><div class="table-wrap"><table><thead><tr>${[t("Raamgroep", "Window group"), t("Aantal", "Count"), "b (m)", "h (m)", "Ad (m²)", "Cu", "Cb", "Ae (m²)"].map((s) => `<th>${s}</th>`).join("")}</tr></thead><tbody>${r.windows.map((w: Row) => `<tr><td>${h(name(w.label))}</td>${["count", "bM", "hM", "adM2", "cu", "cb", "aeM2"].map((k) => `<td>${f(w[k])}</td>`).join("")}</tr>`).join("")}</tbody></table></div></details>`;
  } else {
    html += `<div><small>${t("Aantal personen · bron", "Occupancy · source")}</small><strong>${r.persons === undefined ? t("Niet opgegeven", "Not specified") : f(r.persons)}</strong></div><div><small>${t("Benodigd debiet", "Required airflow")}</small><strong>${f(r.requiredFlowDm3S)} dm³/s</strong></div></div><p><strong>${t("Geleverde capaciteit", "Delivered capacity")}:</strong> ${t("Niet aangetoond", "Not demonstrated")}</p><details><summary>${t("Uitgangspunten uit de bron", "Source assumptions")}</summary><p>${h(name(r.sourceUse))} · ${t("min. personen (bronkolom)", "min. occupancy (source column)")}: ${f(r.minPersons)}</p><p class="small muted">${t("Mechanische toevoer en afvoer; onderwijsfunctie 8,5 dm³/s per persoon. Bronuitgangspunten: toevoer boven 1,8 m; 50% direct van buiten; luchtsnelheid 0,2 m/s, kanalen 5 m/s, roosters 1 m/s. De bronwaarden zijn behouden; kantoor- en overige functies zijn niet herberekend met het onderwijstarief.", "Mechanical supply and extraction; education 8.5 dm³/s per person. Source assumptions: supply above 1.8 m; 50% directly from outside; air velocity 0.2 m/s, ducts 5 m/s, grilles 1 m/s. Source values are retained; office and other uses are not recalculated using the education rate.")}</p></details>`;
  }
  return (
    html +
    "</article>" +
    `<details class="environmental-overview"><summary>${t("Alle bronruimten", "All source rooms")} (${reports.length})</summary>${overview}</details></section>`
  );
}
