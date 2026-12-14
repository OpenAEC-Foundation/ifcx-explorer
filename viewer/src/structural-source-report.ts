import { isReferenceElement } from "./model-elements";
import {renderMemberDiagrams} from "./structural-diagram";
import { projectIndex, type Project, type Node } from "./project";
import { getLanguage, getLocale, tr } from "./i18n";
type Row = Record<string, any>;
const key = "openaec::structuralSourceReport";
const t = (nl: string, en: string) => (getLanguage() === "en" ? en : nl);
const e = (s: unknown) =>
  String(s ?? "—").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
const num = (n: unknown) =>
  typeof n === "number"
    ? new Intl.NumberFormat(getLocale(), { maximumFractionDigits: 3 }).format(n)
    : (n ?? "—");
const page = (r: Row) => `PDF ${r.source.pdfPage} · §${r.source.section}`;
const table = (caption: string, heads: string[], rows: unknown[][]) =>
  `<div class="structural-table"><table><caption>${e(caption)}</caption><thead><tr>${heads.map((h) => `<th scope="col">${e(h)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((v) => `<td>${e(num(v))}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
export function structuralSourceRefs(p: Project, path: string): string[] {
  const n = p.nodes[path],
    r = n?.attributes[key];
  return [
    ...new Set<string>([
      ...(r?.modelRefs ?? []),
      ...(n?.attributes["openaec::structuralReport"]?.supports ?? []).map(
        (s: Row) => s.element,
      ),
    ]),
  ];
}
/** The extension is a source report, not a solver or geometric registration. */
export function validateStructuralSourceReport(
  p: Project,
  path: string,
  value: any,
): void {
  const bad = (): never => {
    throw Error("Ongeldige viewer-invoer: structuralSourceReport " + path);
  };
  const obj = (v: any): Row =>
    !v || typeof v !== "object" || Array.isArray(v) ? bad() : v;
  const arr = (v: any): any[] =>
    !Array.isArray(v) || v.length > 3000 ? bad() : v;
  const text = (v: any): string => (typeof v !== "string" || !v ? bad() : v);
  const finite = (v: any): number =>
    typeof v !== "number" || !Number.isFinite(v) ? bad() : v;
  const integer = (v: any) => (!Number.isSafeInteger(v) || v < 1 ? bad() : v);
  const ref = (id: any, kind: string) => {
    text(id);
    if (!p.nodes[id]?.attributes[kind]) bad();
  };
  const row = (v: any, fields: string[]) => {
    obj(v);
    for (const k of fields) finite(v[k]);
    obj(v.source);
    integer(v.source.pdfPage);
    integer(v.source.printedPage);
    text(v.source.section);
  };
  const vector = (v: any) => {
    if (arr(v).length !== 3) bad();
    v.forEach(finite);
  };
  const r = obj(value);
  if (
    r.version !== 1 ||
    !["foundation-group", "lintel-choice"].includes(r.kind)
  )
    bad();
  ref(r.source, "openaec::source");
  ref(r.drawing, "openaec::drawing");
  const ids = arr(r.modelRefs);
  if (new Set(ids).size !== ids.length) bad();
  const { incoming, outgoing } = projectIndex(p);
  const reports = outgoing.get(path) ?? [];
  for (const id of ids) {
    if (!isReferenceElement(p.nodes[text(id)])) bad();
    if (
      !reports.some(
        (l) => l.target === id && l.relation === "reports",
      )
    )
      bad();
    if (
      !(incoming.get(id) ?? []).some(
        (l) =>
          l.relation === "depicts" &&
          (p.nodes[l.source]?.attributes["openaec::drawingRef"] ?? l.source) ===
            r.drawing,
      )
    )
      bad();
  }
  const d = obj(r.payload);
  if (r.kind === "lintel-choice") {
    for (const k of [
      "maximumOpeningWidthM",
      "masonryHeightM",
      "masonryAreaLoadKnM2",
      "sourceLoadedLengthM",
      "permanentLineLoadKnM",
    ])
      if (finite(d[k]) <= 0) bad();
    for (const k of [
      "supplierDesignation",
      "supplier",
      "sourceConclusion",
      "sourceDate",
    ])
      text(d[k]);
    integer(d.sourcePage);
    if (
      d.assessment?.capacityVerified !== false ||
      d.assessment?.capacityKnM !== null ||
      d.assessment?.unityCheck !== null
    )
      bad();
    if (JSON.stringify(d.modelRefs) !== JSON.stringify(ids)) bad();
    arr(d.drawingRefs).forEach((id) => {
      text(id);
      if (
        !p.nodes[id] ||
        p.nodes[id].attributes["openaec::drawingRef"] !== r.drawing
      )
        bad();
    });
    return;
  }
  for (const k of ["program", "date", "material", "reinforcement"]) text(d[k]);
  const combinations = new Map<string, string>();
  for (const c of arr(d.combinations)) {
    text(c.id);
    text(c.limitState);
    finite(c.gFactor);
    finite(c.qFactor);
    if (combinations.has(c.id)) bad();
    combinations.set(c.id, c.limitState);
  }
  const combination = (id: any) => {
    if (!combinations.has(id)) bad();
  };
  obj(d.binding);
  if (JSON.stringify(d.binding.elementRefs) !== JSON.stringify(ids)) bad();
  const g = obj(d.group);
  integer(g.beamNumber);
  const members = arr(g.members);
  if (!members.length) bad();
  for (const v of arr(g.nodeLoads)) {
    row(v, ["node", "fzKn"]);
    if (!["G", "Q"].includes(v.case)) bad();
  }
  const memberIds = new Set(members.map((m) => integer(m.memberNumber)));
  if (
    memberIds.size !== members.length ||
    JSON.stringify([...memberIds].sort((a, b) => a - b)) !==
      JSON.stringify(
        arr(g.sourceMemberNumbers)
          .slice()
          .sort((a, b) => a - b),
      )
  )
    bad();
  const ordered = arr(g.stationing?.orderedMembers);
  if (
    ordered.length !== members.length ||
    new Set(ordered.map((m) => m.memberNumber)).size !== members.length
  )
    bad();
  for (const m of ordered) {
    if (!memberIds.has(m.memberNumber)) bad();
    finite(m.groupOffsetMm);
    if (m.groupOffsetMm < 0 || m.memberDirection !== "start-to-end") bad();
  }
  const nodeIds = new Set(
    arr(g.nodes).map((v) => {
      integer(v.node);
      vector(v.coordinatesMm);
      if (v.springKnM !== undefined && finite(v.springKnM) <= 0) bad();
      if (v.reactions)
        arr(v.reactions).forEach((s) => {
          row(s, ["fzKn"]);
          combination(s.combination);
        });
      return v.node;
    }),
  );
  const memberStation = (x: any, m: Row) => {
    finite(x);
    if (x < -0.6 || x > m.lengthMm + 0.6) bad();
  };
  for (const m of members) {
    row(m, ["lengthMm", "widthMm", "heightMm"]);
    if (
      m.lengthMm <= 0 ||
      m.widthMm <= 0 ||
      m.heightMm <= 0 ||
      !nodeIds.has(m.startNode) ||
      !nodeIds.has(m.endNode)
    )
      bad();
    const memberNodes=arr(m.nodes);
    if (!memberNodes.length) bad();
    for (const v of memberNodes) {
      if (!nodeIds.has(v.node)) bad();
      memberStation(v.positionMm,m);
    }
    vector(m.startCoordinatesMm);
    vector(m.endCoordinatesMm);
    for (const f of arr(m.forces)) {
      row(f, ["positionMm", "nxKn", "vyKn", "vzKn", "mxKnM", "myKnM", "mzKnM"]);
      memberStation(f.positionMm, m);
      combination(f.combination);
    }
    for (const l of arr(m.loads)) {
      row(l, [
        "q1KnM",
        "q2KnM",
        "startMm",
        "lengthMm",
        "angleDeg",
        "eccentricityMm",
      ]);
      if (
        !["G", "Q"].includes(l.case) ||
        l.startMm < 0 ||
        l.lengthMm <= 0 ||
        l.startMm + l.lengthMm > m.lengthMm + 0.6
      )
        bad();
      text(l.direction);
      text(l.kind);
    }
  }
  for (const d of arr(g.displacements)) {
    row(d, ["node", "dxMm", "dyMm", "dzMm", "drxMrad", "dryMrad", "drzMrad"]);
    if (!nodeIds.has(d.node)) bad();
    combination(d.combination);
    if (!combinations.get(d.combination)?.startsWith("SLS")) bad();
  }
  for (const [k, fields] of Object.entries({
    bending: [
      "positionMm",
      "medKnM",
      "mrdKnM",
      "asRequiredMm2",
      "xuMm",
      "xuMaxMm",
    ],
    crackControl: [
      "positionMm",
      "mkKnM",
      "mrkKnM",
      "spacingMm",
      "maxSpacingMm",
      "diameterMm",
      "maxDiameterMm",
    ],
    torsionZones: ["startMm", "endMm", "additionalLongitudinalMm2"],
    shearTorsionCapacity: [
      "positionMm",
      "vedKn",
      "tedKnM",
      "vrdCKn",
      "trdCKnM",
      "vrdMaxKn",
      "trdMaxKnM",
    ],
    shearTorsionReinforcement: [
      "positionMm",
      "vedKn",
      "tedKnM",
      "aswRequiredMm2Mm",
      "aswProvidedMm2Mm",
      "additionalLongitudinalMm2",
    ],
    longitudinalZones: ["startMm", "endMm", "lengthMm"],
  }))
    for (const v of arr(g[k])) {
      row(v, fields);
      if (k === "bending" && v.combination !== null) bad();
    }
  if (g.coverage?.globalPass !== null) bad();
}
const title = (r: Row) =>
  r.kind === "foundation-group"
    ? t(
        `Fundering · balk ${r.payload.group.beamNumber}`,
        `Foundation · beam ${r.payload.group.beamNumber}`,
      )
    : t(
        `Latei ≤ ${num(r.payload.maximumOpeningWidthM)} m`,
        `Lintel ≤ ${num(r.payload.maximumOpeningWidthM)} m`,
      );
export function renderStructuralSourceReports(
  p: Project,
  selected: string,
  preferred?: string,
): string {
  const records = Object.values(p.nodes).filter((n) => n.attributes[key]);
  records.sort((a, b) => {
    const x = a.attributes[key],
      y = b.attributes[key];
    return (
      x.kind.localeCompare(y.kind) ||
      (x.payload.group?.beamNumber ?? x.payload.sourceRowOrder) -
        (y.payload.group?.beamNumber ?? y.payload.sourceRowOrder)
    );
  });
  const candidates = records.filter((n) =>
    structuralSourceRefs(p, n.path).includes(selected),
  );
  const record =
    records.find(
      (n) =>
        n.path === preferred &&
        (candidates.length === 0 || candidates.includes(n)),
    ) ?? (candidates.length === 1 ? candidates[0] : undefined);
  const choices = (list: Node[]) =>
    `<nav class="structural-report-nav" aria-label="${t("Berekening kiezen", "Choose calculation")}">${list.map((n) => `<button data-structural-report="${e(n.path)}" aria-pressed="${record === n}">${e(title(n.attributes[key]))}</button>`).join("")}</nav>`;
  if (!record)
    return `<section class="structural-report"><h2>${t("Constructieve bronuitvoer", "Structural source output")}</h2><p>${candidates.length ? t("Meerdere rapporten bij deze selectie. Kies een rapport.", "Several reports reference this selection. Choose a report.") : t("Kies een funderingsgroep of lateikeuze. Niet elk brongeval heeft een afzonderlijke modelkoppeling.", "Choose a foundation group or lintel choice. Not every source case has an individual model association.")}</p>${choices(candidates.length ? candidates : records)}</section>`;
  const r = record.attributes[key],
    d = r.payload;
  const select = (id: string, label: string) =>
    `<button data-select="${e(id)}" data-structural-context="${e(record.path)}">${e(label)} ↗</button>`;
  const actions = `<div class="structural-actions">${r.modelRefs.map((id: string) => select(id, t("Bouwdeel in model", "Element in model"))).join("")}<button data-drawing-sheet="${e(r.drawing)}" data-structural-context="${e(record.path)}">CP-21 ↗</button>${select(r.source, t("Bronregistratie", "Source register"))}</div>`;
  const start = `<article class="structural-report" data-report="${e(record.path)}"><div class="section-heading"><h2>${e(title(r))}</h2><span class="status">${t("Bronuitvoer", "Source output")}</span></div>${choices(records)}${actions}`;
  if (r.kind === "lintel-choice")
    return `${start}<p>CB-21 §5.3 · PDF ${e(d.sourcePage)} · ${e(d.sourceDate)}</p>${table(t("Belasting en leverancierskeuze", "Load and supplier choice"), [t("Max. bronbreedte [m]", "Max. source width [m]"), t("Metselwerkhoogte [m]", "Masonry height [m]"), "G [kN/m]", t("Leverancier", "Supplier")], [[d.maximumOpeningWidthM, d.masonryHeightM, d.permanentLineLoadKnM, d.supplier + " " + d.supplierDesignation]])}<p>${t("Metselwerkbelasting", "Masonry area load")}: ${e(num(d.masonryAreaLoadKnM2))} kN/m².</p><p class="warning">${t("Leverancierskeuze volgens bronrapport; draagkracht en benutting zijn niet onafhankelijk gecontroleerd. De oorspronkelijke leverancierstabel is niet opgenomen.", "Supplier choice reported by the source; capacity and utilisation are not independently verified. The original supplier table is not included.")}</p><p>${t("Bronconclusie", "Source conclusion")}: ${e(tr(d.sourceConclusion))}</p><p>${r.modelRefs.length ? t("Gekoppeld op basis van modeltype CN307 D, bronoverspanning 1990 mm en bestaande CP-21-objectkoppeling. Dit bewijst geen gelijkheid van rekenbreedte en vrije opening.", "Associated by model type CN307 D, source span 1990 mm and an existing CP-21 occurrence. This does not establish equality of source width and clear opening.") : t("Alleen brongeval: geen onderbouwde individuele modelkoppeling. CP-21 opent het contextblad.", "Source-only case: no established individual model association. CP-21 opens the context sheet.")}</p></article>`;
  const g = d.group;
  const failure = g.shearTorsionReinforcement.filter(
    (v: Row) => v.sourceFootnote === 3,
  );
  const warning = failure.length
    ? `<p class="warning" role="note"><strong>${t("Bronmelding: dwarskracht voldoet niet.", "Source finding: Shear does not comply.")}</strong> ${failure.map((v: Row) => `${e(num(v.positionMm))} mm: Asw,req ${e(num(v.aswRequiredMm2Mm))} &gt; Asw,prov ${e(num(v.aswProvidedMm2Mm))} mm²/mm · ${e(page(v))}`).join("; ")}</p>`
    : "";
  const bindingNote =
    g.beamNumber === 11
      ? t(
          "Bronstaaf 1455 mm; modeloverspanning 2235 mm. De koppeling geeft context, geen gelijkheid van lengten.",
          "Source member 1455 mm; model span 2235 mm. The association provides context, not equal lengths.",
        )
      : [15, 17].includes(g.beamNumber)
        ? t(
            "Het bronmodel bevat ook een 700 mm lang segment van 400 × 250 mm. Dit gereduceerde segment is niet afzonderlijk in de fysieke IFC-balk van 400 × 600 mm weergegeven.",
            "The source model also contains a 700 mm segment of 400 × 250 mm. This reduced segment is not individually represented in the physical 400 × 600 mm IFC beam.",
          )
        : "";
  const membership = g.members.map((m: Row) => [
    m.memberNumber,
    m.startNode + " → " + m.endNode,
    m.widthMm + " × " + m.heightMm,
    m.lengthMm,
  ]);
  const supports = g.nodes.filter((v: Row) => v.springKnM);
  const prior = record.attributes["openaec::structuralReport"];
  const legacySupports = prior
    ? `<div class="structural-actions">${prior.supports.map((s: Row) => select(s.element, t("Paal bij knoop ", "Pile at node ") + s.node)).join("")}</div>`
    : "";
  const memberTables = g.members
    .map(
      (m: Row) =>
        `<details open><summary>${t("Staaf", "Member")} ${m.memberNumber} · ${e(num(m.lengthMm))} mm</summary>${table(
          t("Lijnlasten · staafas", "Line loads · member axis"),
          [
            t("Geval", "Case"),
            t("Type", "Type"),
            "q1 [kN/m]",
            "q2 [kN/m]",
            t("Van [mm]", "From [mm]"),
            t("Tot [mm]", "To [mm]"),
            t("Bron", "Source"),
          ],
          m.loads.map((v: Row) => [
            v.case,
            v.kind,
            v.q1KnM,
            v.q2KnM,
            v.startMm,
            v.startMm + v.lengthMm,
            page(v),
          ]),
        )}${table(
          t(
            "Omhullende staafkrachten · staafas",
            "Member force envelope samples · member axis",
          ),
          [
            "x [mm]",
            "C",
            "N [kN]",
            "Vz [kN]",
            "Mx [kNm]",
            "My [kNm]",
            t("Bron", "Source"),
          ],
          m.forces.map((v: Row) => [
            v.positionMm,
            v.combination,
            v.nxKn,
            v.vzKn,
            v.mxKnM,
            v.myKnM,
            page(v),
          ]),
        )}</details>`,
    )
    .join("");
  return `${start}<p class="small muted">${e(d.program)} · ${e(d.date)} · ${e(d.material)} · ${e(d.reinforcement)} · CB-21 §5.2 / ${e(g.sourceSection)}</p>${warning}
 <p class="warning">${t("Uitvoer uit het gekoppelde bronmodel; geen herberekening of algemene voldoet-status. Modelverwijzingen geven context. Alleen de eerder gecontroleerde paalcentra van groepen 1, 14, 16 en 19 hebben een exacte lokale XY-overeenkomst; hoogteregistratie is niet vastgesteld.", "Output from the coupled source model; no recalculation or overall pass. Model associations provide context. Only the previously checked pile centres of groups 1, 14, 16 and 19 have an exact local XY correspondence; elevation registration is not established.")}</p>
 ${!r.modelRefs.length ? `<p>${t("Geen afzonderlijk modelonderdeel vastgesteld; dit rapport is gekoppeld aan de constructieve bron en CP-21 als contextblad.", "No individual model element established; this report links to the structural source and CP-21 context sheet.")}</p>` : ""}
 ${table(t("Rekenstaven", "Analysis members"), [t("Staaf", "Member"), t("Knopen", "Nodes"), t("Profiel [mm]", "Section [mm]"), t("Lengte [mm]", "Length [mm]")], membership)}
 ${bindingNote ? `<p class="warning">${e(bindingNote)}</p>` : ""}
 ${g.beamNumber === 10 ? `<p class="small muted">${t("De hoofdrapportage en de bijlage wisselen G/Q bij één lasttraject. Hier zijn de invoerwaarden uit de solverbijlage behouden; geen eigen correctie.", "The main report and appendix interchange G/Q for one load segment. This view retains the solver appendix inputs without applying a correction.")}</p>` : ""}
 ${renderMemberDiagrams(g,r.modelRefs,record.path,prior,selected)}
 ${table(t('Broncombinaties','Source combinations'),['C',t('Grenstoestand','Limit state'),'G ×','Q ×',t('Bron','Source')],d.combinations.map((c:Row)=>[c.id,c.limitState,c.gFactor,c.qFactor,page(c)]))}
 <p class="small muted">${t("Krachten en lasten gebruiken de afzonderlijke staafas; wapeningsrijen gebruiken de groepsas. Bronlengten en stations zijn afzonderlijk afgerond. Er wordt geen doorlopende momentlijn van verschillende combinaties gemaakt.", "Forces and loads use each member axis; reinforcement rows use the group axis. Source lengths and stations are independently rounded. Samples from different combinations are not joined into a moment curve.")}</p>
 <details><summary>${t("Belastingen en staafkrachten", "Loads and member forces")}</summary>${memberTables}${table(
   t("Knooplasten", "Nodal loads"),
   [t("Knoop", "Node"), t("Bronwaarden", "Source values"), t("Bron", "Source")],
   g.nodeLoads.map((v: Row) => [
     v.node,
     v.case + " · Fz " + num(v.fzKn) + " kN",
     page(v),
   ]),
 )}</details>
 <details><summary>${t("Paalveren, reacties en verplaatsingen", "Pile springs, reactions and displacements")}</summary>${legacySupports}${table(
   t(
     "Bronveren en reacties · geheel gekoppeld model",
     "Source springs and reactions · entire coupled model",
   ),
   [t("Knoop", "Node"), "k [kN/m]", "C", "Fz [kN]", t("Bron", "Source")],
   supports.flatMap((v: Row) =>
     (v.reactions ?? []).map((s: Row) => [
       v.node,
       v.springKnM,
       s.combination,
       s.fzKn,
       page(s),
     ]),
   ),
 )}<p class="small muted">${t("Deze reacties vervangen de ontwerpbelastingen in Pile Plan niet.", "These reactions do not replace the design loads in Pile Plan.")}</p>${table(
   t("BGT-verplaatsingen", "SLS displacements"),
   [t("Knoop", "Node"), "C", "dz [mm]", t("Bron", "Source")],
   g.displacements.map((v: Row) => [v.node, v.combination, v.dzMm, page(v)]),
 )}</details>
 <details open><summary>${t("Buiging en wapening", "Bending and reinforcement")}</summary>${table(
   t("Buigontwerprijen · groepsas", "Bending-design rows · group axis"),
   [
     "x [mm]",
     "MEd [kNm]",
     "MRd [kNm]",
     "As,req [mm²]",
     t("Zijde", "Side"),
     t("Wapening", "Reinforcement"),
     t("Bron", "Source"),
   ],
   g.bending.map((v: Row) => [
     v.positionMm,
     v.medKnM,
     v.mrdKnM,
     v.asRequiredMm2,
     t(
       v.side === "top" ? "Boven" : "Onder",
       v.side === "top" ? "Top" : "Bottom",
     ),
     v.reinforcement,
     page(v),
   ]),
 )}<p class="small muted">${t("Combinatienummers zijn niet afgedrukt bij deze ontwerprijen.", "Combination identifiers are not printed for these design rows.")}</p>${table(
   t(
     "Langswapeningstrajecten · groepsas",
     "Longitudinal reinforcement ranges · group axis",
   ),
   [
     t("Van [mm]", "From [mm]"),
     t("Tot [mm]", "To [mm]"),
     t("Zijde", "Side"),
     t("Wapening", "Reinforcement"),
     t("Bron", "Source"),
   ],
   g.longitudinalZones.map((v: Row) => [
     v.startMm,
     v.endMm,
     v.side,
     v.reinforcement,
     page(v),
   ]),
 )}</details>
 <details><summary>${t("Scheurbeheersing · indirecte bronmethode", "Crack control · indirect source method")}</summary><p>${t("Geen berekende scheurwijdte beschikbaar; dit zijn de afgedrukte moment-, diameter- en afstandsgrenzen.", "No calculated crack width is available; these are the printed moment, diameter and spacing limits.")}</p>${table(
   t("Scheurbeheersing · groepsas", "Crack control · group axis"),
   [
     "x [mm]",
     "Mk [kNm]",
     "MRk [kNm]",
     "s [mm]",
     "s,max [mm]",
     "Ø [mm]",
     "Ø,max [mm]",
     t("Bron", "Source"),
   ],
   g.crackControl.map((v: Row) => [
     v.positionMm,
     v.mkKnM,
     v.mrkKnM,
     v.spacingMm,
     v.maxSpacingMm,
     v.diameterMm,
     v.maxDiameterMm,
     page(v),
   ]),
 )}</details>
 <details><summary>${t("Dwarskracht en wringing", "Shear and torsion")}</summary>${table(
   t(
     "Extra langswapening voor wringing · groepsas",
     "Additional longitudinal torsion reinforcement · group axis",
   ),
   [
     t("Van [mm]", "From [mm]"),
     t("Tot [mm]", "To [mm]"),
     "Asl [mm²]",
     t("Beugels", "Stirrups"),
     t("Voetnoot", "Footnote"),
     t("Bron", "Source"),
   ],
   g.torsionZones.map((v: Row) => [
     v.startMm,
     v.endMm,
     v.additionalLongitudinalMm2,
     v.stirrups,
     v.sourceFootnote ?? "—",
     page(v),
   ]),
 )}<p>${t("Voetnoot 6: extra langswapening gelijkmatig langs de omtrek verdelen. De 6 is geen deel van het wapeningsoppervlak.", "Footnote 6: distribute additional longitudinal reinforcement uniformly around the perimeter. The 6 is not part of the reinforcement area.")}</p>${table(
   t("Broncapaciteiten · groepsas", "Source capacities · group axis"),
   [
     "x [mm]",
     "VEd [kN]",
     "TEd [kNm]",
     "VRd,c [kN]",
     "TRd,c [kNm]",
     "VRd,max [kN]",
     "TRd,max [kNm]",
     t("Bron", "Source"),
   ],
   g.shearTorsionCapacity.map((v: Row) => [
     v.positionMm,
     v.vedKn,
     v.tedKnM,
     v.vrdCKn,
     v.trdCKnM,
     v.vrdMaxKn,
     v.trdMaxKnM,
     page(v),
   ]),
 )}${table(
   t("Beugelwapening · groepsas", "Stirrup reinforcement · group axis"),
   [
     "x [mm]",
     "Asw,req [mm²/mm]",
     "Asw,prov [mm²/mm]",
     t("Voetnoot", "Footnote"),
     t("Bron", "Source"),
   ],
   g.shearTorsionReinforcement.map((v: Row) => [
     v.positionMm,
     v.aswRequiredMm2Mm,
     v.aswProvidedMm2Mm,
     v.sourceFootnote ?? "—",
     page(v),
   ]),
 )}</details></article>`;
}
