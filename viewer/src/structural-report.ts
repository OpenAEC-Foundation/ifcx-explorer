import { elementPile, isReferenceElement } from "./model-elements";
import { renderStructuralSourceReports } from "./structural-source-report";
import type { Project } from "./project";
import { getLanguage, getLocale } from "./i18n/language";

type Row = Record<string, any>;
export type StructuralReport = Row & {
  element: string;
  member: string;
  drawing: string;
  source: string;
  supports: Row[];
  loads: Row[];
  combinations: Row[];
  forces: Row[];
  bending: Row[];
  displacements: Row[];
};
/** Validate only the report format this view consumes, before publishing a project. */
export function validateStructuralReport(
  p: Project,
  value: any,
): asserts value is StructuralReport {
  const bad = (): never => {
    throw new Error("Ongeldige viewer-invoer: structuralReport");
  };
  const object = (v: any): Row =>
    !v || typeof v !== "object" || Array.isArray(v) ? bad() : v;
  const string = (v: any) => (typeof v !== "string" || !v.length ? bad() : v);
  const number = (v: any): number =>
    typeof v !== "number" || !Number.isFinite(v) ? bad() : v;
  const positive = (v: any) => (number(v) <= 0 ? bad() : v);
  const array = (v: any): any[] =>
    !Array.isArray(v) || !v.length || v.length > 2000 ? bad() : v;
  const ref = (v: any, kind: string) => {
    string(v);
    if (!p.nodes[v]?.attributes[kind]) bad();
  };
  const r = object(value);
  for (const key of ["beamNumber", "sourceMemberNumber"])
    if (r[key] !== undefined && (!Number.isSafeInteger(r[key]) || r[key] < 1))
      bad();
  if (r.version !== 1 || r.status !== "source-output") bad();
  for (const key of [
    "program",
    "date",
    "sourceSection",
    "material",
    "reinforcement",
  ])
    string(r[key]);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.date)) bad();
  for (const key of [
    "lengthMm",
    "modelExtentMm",
    "widthMm",
    "heightMm",
    "effectiveEMpa",
  ])
    positive(r[key]);
  if (!isReferenceElement(p.nodes[string(r.element)])) bad();
  for (const [key, kind] of [
    ["member", "openaec::analysisMember"],
    ["drawing", "openaec::drawing"],
    ["source", "openaec::source"],
  ])
    ref(r[key], kind);
  array(r.pages).forEach((v) => {
    if (!Number.isSafeInteger(v) || v < 1) bad();
  });
  if (r.outputPages !== undefined) {
    const pages = object(r.outputPages);
    for (const key of [
      "forces",
      "reactions",
      "displacements",
      "bending",
      "torsion",
    ])
      array(pages[key]).forEach((v) => {
        if (!Number.isSafeInteger(v) || !r.pages.includes(v)) bad();
      });
  }
  if (
    p.nodes[r.member].attributes["openaec::analysisMember"].lengthMm !==
      r.lengthMm ||
    !p.links.some(
      (l) =>
        l.source === r.member &&
        l.target === r.element &&
        l.relation === "analyses",
    )
  )
    bad();
  const hasDrawing = (id: string) =>
    p.links.some(
      (l) =>
        l.target === id &&
        l.relation === "depicts" &&
        (p.nodes[l.source]?.attributes["openaec::drawingRef"] ?? l.source) ===
          r.drawing,
    );
  if (!hasDrawing(r.element)) bad();
  const bounds = (id: string) => {
    const b = p.nodes[id]?.attributes["openaec::bounds"];
    if (!Array.isArray(b) || b.length !== 2) bad();
    for (const v of b) {
      if (!Array.isArray(v) || v.length !== 3) bad();
      v.forEach(number);
    }
    return b as number[][];
  };
  const station = (v: any) => {
    number(v);
    if (v < 0 || v > r.lengthMm) bad();
  };
  const mapping = object(r.mapping);
  if (
    mapping.kind !== "local-xy-support-correspondence" ||
    mapping.zRegistration !== "not-established"
  )
    bad();
  for (const key of ["originM", "axis"]) {
    if (array(mapping[key]).length !== 2) bad();
    mapping[key].forEach(number);
  }
  if (Math.abs(Math.hypot(...mapping.axis) - 1) > 1e-6) bad();
  positive(mapping.supportToleranceMm);
  const b = bounds(r.element);
  const extent =
    1000 *
    (Math.abs(mapping.axis[0]) * (b[1][0] - b[0][0]) +
      Math.abs(mapping.axis[1]) * (b[1][1] - b[0][1]));
  if (Math.abs(extent - r.modelExtentMm) > mapping.supportToleranceMm) bad();
  const combinations = new Set<string>();
  array(r.combinations).forEach((v) => {
    const c = object(v);
    string(c.id);
    if (combinations.has(c.id)) bad();
    combinations.add(c.id);
    if (!["ULS", "SLS"].includes(c.limitState)) bad();
    number(c.gFactor);
    number(c.qFactor);
  });
  for (const id of ["1", "2"])
    if (!r.combinations.some((c: Row) => c.id === id && c.limitState === "ULS"))
      bad();
  const combination = (v: any) => {
    if (!combinations.has(v)) bad();
  };
  const seen = new Set<string>();
  array(r.supports).forEach((v) => {
    const s = object(v);
    string(s.node);
    station(s.xMm);
    positive(s.springKnM);
    if (!elementPile(p.nodes[s.element])) bad();
    if (!hasDrawing(s.element)) bad();
    const pb = bounds(s.element);
    for (let i = 0; i < 2; i++)
      if (
        Math.abs(
          1000 * ((pb[0][i] + pb[1][i]) / 2 - mapping.originM[i]) -
            mapping.axis[i] * s.xMm,
        ) > mapping.supportToleranceMm
      )
        bad();
    if (seen.has(s.element)) bad();
    seen.add(s.element);
    if (array(s.reactionsKn).length !== 2) bad();
    s.reactionsKn.forEach(number);
  });
  array(r.loads).forEach((v) => {
    const l = object(v);
    if (
      !["G", "Q"].includes(l.case) ||
      !["self-weight", "superimposed", "variable"].includes(l.kind) ||
      !["G-Z", "L-Z"].includes(l.direction)
    )
      bad();
    number(l.valueKnM);
    positive(l.lengthMm);
    const offset = l.offsetMm ?? 0;
    number(offset);
    if (offset < 0 || offset + l.lengthMm > r.lengthMm + 1e-6 || l.valueKnM > 0)
      bad();
    if (!r.pages.includes(l.page)) bad();
  });
  array(r.forces).forEach((v) => {
    const f = object(v);
    station(f.xMm);
    combination(f.combination);
    ["vzKn", "mxKnM", "myKnM"].forEach((k) => number(f[k]));
  });
  array(r.displacements).forEach((v) => {
    const f = object(v);
    string(f.node);
    station(f.xMm);
    combination(f.combination);
    if (
      !r.combinations.some(
        (c: Row) => c.id === f.combination && c.limitState === "SLS",
      )
    )
      bad();
    number(f.dzMm);
  });
  array(r.bending).forEach((v) => {
    const b = object(v);
    station(b.xMm);
    ["medKnM", "mrdKnM", "asRequiredMm2"].forEach((k) => number(b[k]));
    if (!["top", "bottom"].includes(b.side)) bad();
    string(b.reinforcement);
  });
  const c = object(r.coverage);
  if (
    c.context !== "coupled-foundation-model" ||
    c.verification !== "transcribed-not-recomputed" ||
    c.globalPass !== null ||
    c.crackControl !== "not-transcribed" ||
    c.shearTorsion !== "not-transcribed"
  )
    bad();
  positive(c.torsionAdditionalLongitudinalMm2);
  if (c.torsionZones !== undefined) {
    let end = 0,
      max = 0;
    for (const zone of array(c.torsionZones)) {
      const z = object(zone);
      station(z.fromMm);
      station(z.toMm);
      number(z.requiredMm2);
      string(z.stirrups);
      if (z.fromMm !== end || z.toMm <= z.fromMm || z.requiredMm2 < 0) bad();
      end = z.toMm;
      max = Math.max(max, z.requiredMm2);
    }
    if (end !== r.lengthMm || max !== c.torsionAdditionalLongitudinalMm2) bad();
  }
}
const e = (value: unknown) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
const t = (nl: string, en: string) => (getLanguage() === "en" ? en : nl);
const n = (v: number) =>
  new Intl.NumberFormat(getLocale(), { maximumFractionDigits: 3 }).format(v);
const table = (caption: string, heads: string[], rows: unknown[][]) =>
  `<div class="structural-table"><table><caption>${e(caption)}</caption><thead><tr>${heads.map((h) => `<th scope="col">${e(h)}</th>`).join("")}</tr></thead><tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${e(cell)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;

const reportTitle = (r: Row) =>
  t(
    `Fundering · balk ${r.beamNumber ?? 1}`,
    `Foundation · beam ${r.beamNumber ?? 1}`,
  );
export function renderStructuralReport(
  p: Project,
  selected: string,
  preferred?: string,
): string {
  if (Object.values(p.nodes).some(n => n.attributes["openaec::structuralSourceReport"]))
    return renderStructuralSourceReports(p, selected, preferred);
  const reports = Object.values(p.nodes)
    .filter((n) => n.attributes["openaec::structuralReport"])
    .sort(
      (a, b) =>
        (a.attributes["openaec::structuralReport"].beamNumber ?? 1) -
        (b.attributes["openaec::structuralReport"].beamNumber ?? 1),
    );
  const candidates = reports.filter((n) => {
    const r = n.attributes["openaec::structuralReport"];
    return (
      r.element === selected ||
      r.supports.some((s: Row) => s.element === selected)
    );
  });
  const record =
    candidates.find((n) => n.path === preferred) ??
    (candidates.length === 1 ? candidates[0] : undefined);
  const choices = (list: typeof reports) =>
    `<nav class="structural-report-nav" aria-label="${t("Berekening kiezen", "Choose calculation")}">${list
      .map((n) => {
        const r = n.attributes["openaec::structuralReport"];
        return `<button data-structural-report="${e(n.path)}" aria-pressed="${n.path === record?.path}">${e(reportTitle(r))} · ${n === record ? "●" : "↗"}</button>`;
      })
      .join("")}</nav>`;
  if (!record)
    return `<section class="structural-report"><h2>${t("Constructieve bronuitvoer", "Structural source output")}</h2><p>${candidates.length > 1 ? t("Meerdere berekeningen bij deze paal. Kies het gewenste rapport:", "Several calculations reference this pile. Choose the report:") : t("Geen gekoppelde berekening voor dit bouwdeel. Kies een uitgewerkt onderdeel:", "No linked calculation for this building element. Choose a documented component:")}</p>${choices(candidates.length ? candidates : reports)}</section>`;
  const r = record.attributes["openaec::structuralReport"] as StructuralReport;
  const select = (id: string, text: string) =>
    `<button data-select="${e(id)}" data-structural-context="${e(record.path)}" ${id === selected ? 'aria-current="true"' : ""}>${e(text)} ↗</button>`;
  const page = (key: string, original: number) =>
    `${t("PDF p. ", "PDF p. ")}${(r.outputPages?.[key] ?? [original]).map(n).join(", ")}`;
  const x = (mm: number) => 70 + (mm / r.lengthMm) * 820;
  const beamY = 55 + r.loads.length * 45,
    svgHeight = beamY + 150;
  const schematic = `<svg class="structural-schematic" viewBox="0 0 960 ${svgHeight}" role="img" aria-label="${e(reportTitle(r) + t(" · veeropleggingen en lijnlasttrajecten", " · spring supports and line load ranges"))}">${r.loads
    .map((l, i) => {
      const offset = l.offsetMm ?? 0,
        a = x(offset),
        b = x(offset + l.lengthMm),
        y = 47 + i * 45,
        count = Math.max(1, Math.ceil((13 * l.lengthMm) / r.lengthMm));
      return `<text x="70" y="${y - 12}">${e(`${l.case}: ${n(l.valueKnM)} kN/m · ${n(offset)}–${n(offset + l.lengthMm)} mm`)}</text><path class="load" d="M${a} ${y}H${b}"/>${Array.from(
        { length: count },
        (_, j) => {
          const at = a + ((j + 0.5) * (b - a)) / count;
          return `<path class="load" d="M${at} ${y}v20m-4-6 4 6 4-6"/>`;
        },
      ).join("")}`;
    })
    .join(
      "",
    )}<g data-select="${e(r.element)}" data-structural-context="${e(record.path)}" tabindex="0" role="button" aria-label="${e(reportTitle(r))}"><path class="beam" d="M70 ${beamY}H890"/><path class="hit" d="M70 ${beamY}H890"/></g>${r.supports.map((s) => `<g data-select="${e(s.element)}" data-structural-context="${e(record.path)}" tabindex="0" role="button" aria-label="${e(t("Selecteer paal bij knoop ", "Select pile at node ") + s.node)}" class="${s.element === selected ? "selected" : ""}"><path d="M${x(s.xMm)} ${beamY + 2}v9l-8 6 16 8-16 8 16 8-8 6v12m-18 0h36"/><rect class="hit" x="${x(s.xMm) - 24}" y="${beamY - 6}" width="48" height="71"/><text text-anchor="middle" x="${x(s.xMm)}" y="${beamY + 85}">${t("Knoop ", "Node ")}${e(s.node)}</text><text text-anchor="middle" x="${x(s.xMm)}" y="${beamY + 107}">${n(s.xMm)} mm</text></g>`).join("")}<text x="70" y="${beamY + 140}">${e(t("Bronas: ", "Source axis: ") + `0–${n(r.lengthMm)} mm · ` + t("veren: ", "springs: ") + [...new Set(r.supports.map((v) => n(v.springKnM)))].join(" / ") + " kN/m")}</text></svg>`;
  const rows = r.bending.map((b) => [
    n(b.xMm),
    n(b.medKnM),
    n(b.mrdKnM),
    n(b.asRequiredMm2),
    t(
      b.side === "top" ? "Boven" : "Onder",
      b.side === "top" ? "Top" : "Bottom",
    ),
    b.reinforcement,
  ]);
  return `<article class="structural-report" data-report="${e(record.path)}"><div class="section-heading"><h2>${e(reportTitle(r))}</h2><span class="status">${t("Bronuitvoer", "Source output")}</span></div><p class="small muted">${e(r.program)} · ${e(r.date)} · CB-21 §${e(r.sourceSection)} · ${t("bronstaaf", "source member")} ${e(r.sourceMemberNumber ?? 1)} · ${t("Bijlage A, PDF-pagina’s", "Appendix A, PDF pages")} ${r.pages.map(n).join(", ")}</p>
  ${choices(reports)}<div class="structural-actions">${select(r.element, t("Selecteer balk in gebouw", "Select beam in building"))}<button data-drawing-sheet="${e(r.drawing)}">${t("Constructietekening CP-21", "Structural drawing CP-21")} ↗</button>${select(r.source, t("Bronregistratie", "Source register"))}</div>
  <div class="structural-summary"><div><span>${t("Doorsnede", "Section")}</span><strong>${n(r.widthMm)} × ${n(r.heightMm)} mm</strong><small>${e(r.material)} · ${e(r.reinforcement)}</small></div><div><span>${t("Rekenlengte", "Analytical length")}</span><strong>${n(r.lengthMm)} mm</strong><small>${t("IFC-vormlengte", "IFC mesh extent")}: ${n(r.modelExtentMm)} mm</small></div><div><span>${t("Opleggingen", "Supports")}</span><strong>${r.supports.length} ${t("paalveren", "pile springs")}</strong><small>${t("Geregistreerde bronresultaten", "Recorded source results")}</small></div></div>
  <p class="warning">${t("De paalcentra komen overeen in lokaal XY. Eindpunten en globale hoogteregistratie zijn niet gelijkgesteld. Dit is bronuitvoer uit het gekoppelde funderingsmodel, geen herberekening van de IFC-vorm.", "The pile centres correspond in local XY. Endpoints and global elevation registration are not equated. This is source output from the coupled foundation model, not a recalculation of the IFC geometry.")}</p>
  <h3>${t("Rekenmodel en belastingen", "Analysis model and loads")}</h3>${schematic}<div class="structural-actions">${r.supports.map((s) => select(s.element, t("Paal bij knoop ", "Pile at node ") + s.node)).join("")}</div>
  ${table(
    t(
      "Lijnlasten per traject · negatief = bronrichting omlaag",
      "Line loads by range · negative = source downward direction",
    ),
    [
      t("Geval", "Case"),
      t("Type", "Type"),
      t("Richting", "Direction"),
      "q [kN/m]",
      t("Van [mm]", "From [mm]"),
      t("Tot [mm]", "To [mm]"),
    ],
    r.loads.map((l) => [
      l.case,
      t(
        l.kind === "self-weight"
          ? "Eigengewicht"
          : l.kind === "superimposed"
            ? "Overige permanent"
            : "Veranderlijk",
        l.kind === "self-weight"
          ? "Self weight"
          : l.kind === "superimposed"
            ? "Superimposed permanent"
            : "Variable",
      ),
      l.direction,
      n(l.valueKnM),
      n(l.offsetMm ?? 0),
      n((l.offsetMm ?? 0) + l.lengthMm),
    ]),
  )}
  <p class="small muted">${t("Combinaties uit de bron", "Source combinations")}: ${r.combinations.map((c) => `${e(c.id)} (${e(c.limitState)}): ${n(c.gFactor)}G + ${n(c.qFactor)}Q`).join(" · ")}. E = ${n(r.effectiveEMpa)} N/mm² (${t("effectieve bronwaarde", "effective source value")}).</p>
  <details open><summary>${t("Krachten en verplaatsingen", "Forces and displacements")}</summary>
  ${table(
    t(
      "Geselecteerde omhullende staafkrachten",
      "Selected member force envelope samples",
    ) +
      " · " +
      page("forces", 21),
    [
      "x [mm]",
      t("Combinatie", "Combination"),
      "Vz [kN]",
      "Mx [kNm]",
      "My [kNm]",
    ],
    r.forces.map((f) => [
      n(f.xMm),
      f.combination,
      n(f.vzKn),
      n(f.mxKnM),
      n(f.myKnM),
    ]),
  )}
  <p class="small muted">${t("Elke rij behoudt zijn broncombinatie; dit is geen doorlopende momentlijn van één belastingstoestand. Dubbele stations behouden beide zijden van een sprong in dwarskracht.", "Each row retains its source combination; this is not a continuous moment curve for a single load state. Duplicate stations retain both sides of a shear-force jump.")}</p>
  ${table(
    t(
      "Paalreacties van het gehele gekoppelde model",
      "Pile reactions of the whole coupled model",
    ) +
      " · " +
      page("reactions", 20),
    [t("Knoop", "Node"), "x [mm]", "Fz · C1 [kN]", "Fz · C2 [kN]"],
    r.supports.map((s) => [s.node, n(s.xMm), ...s.reactionsKn.map(n)]),
  )}
  <p class="small muted">${t("Deze reacties zijn geen afzonderlijk berekende belastingafdracht van alleen deze balk en vervangen de PP-21-ontwerpbelastingen in Pile Plan niet.", "These reactions are not an isolated load distribution from this beam and do not replace PP-21 design loads in Pile Plan.")}</p>
  ${table(
    t(
      "Verticale knoopverplaatsingen · BGT",
      "Vertical nodal displacements · SLS",
    ) +
      " · " +
      page("displacements", 29),
    [t("Knoop", "Node"), "x [mm]", t("Combinatie", "Combination"), "dz [mm]"],
    r.displacements.map((f) => [f.node, n(f.xMm), f.combination, n(f.dzMm)]),
  )}</details>
  <details open><summary>${t("Buiging en wapening · bronselectie", "Bending and reinforcement · source selection")}</summary>${table(t("Gepubliceerde buigontwerprijen", "Published bending-design rows") + " · " + page("bending", 33), ["x [mm]", "MEd [kNm]", "MRd [kNm]", "As,req [mm²]", t("Zijde", "Side"), t("Wapening", "Reinforcement")], rows)}
  ${
    r.coverage.torsionZones
      ? table(
          t(
            "Extra langswapening voor wringing per traject",
            "Additional longitudinal torsion reinforcement by range",
          ) +
            " · " +
            page("torsion", 34),
          [
            t("Van [mm]", "From [mm]"),
            t("Tot [mm]", "To [mm]"),
            "Asl [mm²]",
            t("Beugels", "Stirrups"),
          ],
          r.coverage.torsionZones.map((z: Row) => [
            n(z.fromMm),
            n(z.toMm),
            n(z.requiredMm2),
            z.stirrups,
          ]),
        )
      : ""
  }
  <p class="warning">${r.coverage.torsionZones ? t("Maximaal volgens de getoonde brontrajecten: ", "Maximum in the displayed source ranges: ") : ""}${t("De bron vraagt extra langswapening voor wringing: ", "The source requires additional longitudinal reinforcement for torsion: ")}${n(r.coverage.torsionAdditionalLongitudinalMm2)} mm² ${t("langs de omtrek (opmerking 6 in de bron). De buigtabel is geen volledige beoordeling: scheurbeheersing, dwarskracht en wringing zijn hier niet volledig overgenomen. Er wordt geen algemene voldoet-status toegekend.", "distributed around the perimeter (source note 6). The bending table is not a complete assessment: crack control, shear and torsion are not fully transcribed here. No overall pass status is assigned.")}</p></details></article>`;
}
