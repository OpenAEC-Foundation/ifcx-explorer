import { readAttribute, studioAttributes } from "../studio-attributes";
import { getLanguage, referenceTitle, referenceActivityTitle } from "../i18n";
import { referenceLabel } from "../reference-label";
import { existingPiles } from "./pile-context";
import { elementPile } from "../model-elements";
import {
  isPhysical, label, projectIndex, projectName, singlePilePlan, type Project, type Node,
} from "../project";
export type Studio = "planner" | "calc" | "pile";
export type StudioFile = {
  name: string;
  contents: string;
  mediaType: string;
  warning: string;
};
const nodes = (p: Project, key: string) =>
  (projectIndex(p).byAttribute.get(key) ?? []).filter((n) => readAttribute(n, key));
const mapping = (p: Project, n: Node) => ({
  project: p.manifest.projectId,
  document: n.path,
  elements: [...new Set((projectIndex(p).outgoing.get(n.path) ?? [])
    .filter((l) => l.relation === "schedules" && isPhysical(p.nodes[l.target]))
    .map((l) => l.target))],
});
/** Deterministic 128-bit identifier, encoded in IFC's 22-character alphabet. */
export function guid(text: string): string {
  let hex = "";
  for (let seed = 0; seed < 4; seed++) {
    let h = (2166136261 + seed * 1597334677) >>> 0;
    for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
    hex += h.toString(16).padStart(8, "0");
  }
  let n = BigInt("0x" + hex),
    s = "";
  const chars =
    "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$";
  for (let i = 0; i < 22; i++) {
    s = chars[Number(n & 63n)] + s;
    n >>= 6n;
  }
  return s;
}
const finite = (n: any, name: string) => {
  if (typeof n !== "number" || !Number.isFinite(n))
    throw Error(localized(`Ongeldige ${name}`, `Invalid ${name}`));
  return n;
};
const warning =
  "Illustratief IFCX-referentieproject; geen uitvoeringsdocument.";
const localized = (nl: string, en: string) =>
  getLanguage() === "en" ? en : nl;
/** Display aliases only for curated work-package names; source names stay in notes. */
function activityLabel(node: Node): string {
  return referenceActivityTitle(label(node));
}

export function studioFile(studio: Studio, p: Project): StudioFile {
  if (studio === "planner")
    return {
      name: localized("referentieschool.ifc", "reference-school.ifc"),
      mediaType: "application/x-step",
      contents: planner(p),
      warning: localized(
        "Illustratieve planning; bronvensters handmatig vastgezet, einddatum exclusief.",
        "Illustrative schedule; source time windows are fixed manually, end date exclusive.",
      ),
    };
  if (studio === "calc")
    return {
      name: localized("referentieschool.ifcCalc", "reference-school.ifcCalc"),
      mediaType: "application/json",
      contents: JSON.stringify(calc(p), null, 2),
      warning: localized(
        "Voorbeeldbegroting met fictieve tarieven; uitsluitend directe kosten.",
        "Illustrative estimate with synthetic rates; direct costs only.",
      ),
    };
  return {
    name: localized(
      "referentieschool-TEST.ifcpp",
      "reference-school-TEST.ifcpp",
    ),
    mediaType: "application/json",
    contents: JSON.stringify(pile(p), null, 2),
    warning: localized(
      "TESTPROJECT: draagkracht fictief; sonderingsplaatsing indicatief. Geen funderingsadvies.",
      "TEST PROJECT: synthetic capacities; indicative CPT positions. Not a foundation design.",
    ),
  };
}
function calc(p: Project) {
  const rows = [
    ...nodes(p, studioAttributes.costItem),
    ...nodes(p, studioAttributes.estimateItem),
  ];
  const items = rows.map((n, i) => {
    const c =
        readAttribute(n, studioAttributes.estimateItem) ??
        readAttribute(n, studioAttributes.costItem),
      q = p.nodes[c.quantity]?.attributes["openaec::quantity"],
      target = projectIndex(p).outgoing.get(n.path)?.find((link) =>
        (link.relation === "costs" || link.relation === "estimates") &&
        isPhysical(p.nodes[link.target]),
      )?.target;
    if (!q)
      throw Error(
        localized("Kostenpost zonder hoeveelheid", "Cost item has no quantity"),
      );
    // An estimate that is not tied to a model describes its lines itself.
    const priced = target ? p.nodes[target] : n;
    const quantity = finite(q.value, localized("hoeveelheid", "quantity")),
      rate = finite(c.rate ?? c.rateEurPerKg, localized("tarief", "rate")),
      total = finite(c.total ?? c.totalEur, localized("bedrag", "amount"));
    if (Math.round(quantity * rate * 100) !== Math.round(total * 100))
      throw Error(
        localized(
          "Kostenpost met afwijkend bedrag",
          "Cost item amount does not match",
        ),
      );
    const exportRate = quantity > 0 ? total / quantity : rate;
    return {
      id: n.path,
      parentId: null,
      sortOrder: i,
      code: String(i + 1),
      description: referenceLabel(p, priced),
      unit: q.unit,
      quantity,
      materialPrice: null,
      laborPrice: null,
      unitPrice: exportRate,
      total,
      isCollapsed: false,
      depth: 0,
      quantityOrigin: {
        source: "ifcx",
        label: referenceLabel(p, priced),
        sources: [{
          id: c.quantity,
          name: localized("IFCX-referentieproject", "IFCX reference project"),
          quantityKey: "openaec::quantity.value",
        }],
        formula: "",
        value: quantity,
        unit: q.unit,
      },
      notes: JSON.stringify({
        summary: localized(
          "Geïmporteerde IFCX-hoeveelheid; voorbeeldbegroting met fictieve tarieven. Uitsluitend directe kosten.",
          "Imported IFCX quantity; illustrative estimate with synthetic rates. Direct costs only.",
        ),
        status: "example",
        sourceName: label(priced),
        sourceRate: rate,
        sourceQuantity: quantity,
        sourceQuantityFormula: q.formula ?? "",
        sourceRoundedAmount: total,
        rounding:
          "Native rate = rounded IFCX line amount / source quantity; original rate retained here.",
        ifcx: { project: p.manifest.projectId, document: n.path, elements: target ? [target] : [] },
        assumption: c.assumption ?? warning,
      }),
      ifcGuid: guid(n.path),
      rowType: "begrotingspost",
      staartPercentage: null,
      nr: String(i + 1),
      normQuantity: null,
      normFactor: null,
      normDivisor: null,
      normUnitPrice: exportRate,
      resourceType: null,
      resourceLibraryId: null,
      verrekenbaar: null,
      tariefGroep: null,
    };
  });
  return {
    version: "2.3.0",
    schedule: {
      id: "/cost",
      name: localized(
        "IFCX Referentieschool – voorbeeldbegroting",
        "IFCX Reference School – illustrative estimate",
      ),
      description: localized(
        warning,
        "Illustrative IFCX reference project; not a construction document.",
      ),
      status: "DRAFT",
      predefinedType: "ESTIMATE",
      currency: "EUR",
      projectName: referenceTitle(projectName(p) ?? p.manifest.projectId),
      projectNumber: "IFCX-REFERENCE",
      client: "",
      author: "OpenAEC",
      ifcGuid: guid("/cost"),
      uitvoeringskosten: 0,
      algemeneKosten: 0,
      winstRisico: 0,
      directCostsOnly: true,
    },
    items,
    resourceLibrary: [],
    spreadsheets: { sheets: [], activeSheetId: null },
    createdAt: "2026-10-27T00:00:00Z",
    modifiedAt: "2026-10-27T00:00:00Z",
  };
}
function pile(p: Project) {
  const plan = singlePilePlan(p);
  if (!plan && projectIndex(p).byAttribute.has(studioAttributes.pilePlanInput))
    throw Error(localized("Meerdere palenplannen in dit project", "Multiple pile plans in this project"));
  const a = readAttribute(plan, studioAttributes.pilePlanInput);
  if (
    !plan ||
    !a ||
    a.status !== "synthetic-integration-test" ||
    !Array.isArray(a.loads) ||
    !Array.isArray(a.cpts) ||
    !Array.isArray(a.capacities)
  )
    throw Error(
      localized(
        "Gecontroleerde paalinvoer ontbreekt",
        "Validated pile input is missing",
      ),
    );
  const viewNode = projectIndex(p).byAttribute.get(studioAttributes.pilePlanView)
    ?.find((n) => readAttribute(n, studioAttributes.pilePlanView)?.plan === plan.path);
  const view = readAttribute(viewNode, studioAttributes.pilePlanView);
  const existing = existingPiles(p);
  const refs = (id: string, description: string) => ({
    source_file: "IFCX project.ifcx",
    global_id: id,
    entity: "IfcPile",
    description,
  });
  const loads = a.loads.map((l: any) => {
    if (
      elementPile(p.nodes[l.element])?.status !== "planned" ||
      l.status !== "source-derived"
    )
      throw Error(localized("Ongeldige nieuwe paal", "Invalid new pile"));
    return {
      id: finite(l.number, localized("paalnummer", "pile number")),
      name: localized(`PP-21 paal ${l.number}`, `PP-21 pile ${l.number}`),
      x_mm: finite(l.xMm, "X"),
      y_mm: finite(l.yMm, "Y"),
      design_load_kn: finite(l.designLoadKn, localized("belasting", "load")),
    };
  });
  if (
    new Set(loads.map((l: any) => l.id)).size !== loads.length ||
    !loads.length
  )
    throw Error(
      localized("Dubbele of ontbrekende palen", "Duplicate or missing piles"),
    );
  const cpts = a.cpts.map((c: any) => {
    if (c.status !== "indicative-registration-test")
      throw Error(
        localized("Sonderingsstatus ontbreekt", "CPT status is missing"),
      );
    return {
      id: finite(c.number, "CPT"),
      name: String(c.number),
      x_mm: finite(c.xMm, "CPT X"),
      y_mm: finite(c.yMm, "CPT Y"),
    };
  });
  const capacities = a.capacities.map((c: any) => {
    if (
      c.status !== "synthetic-integration-test" ||
      !cpts.some((s: any) => s.id === c.cptId)
    )
      throw Error(
        localized("Onbekende draagkrachtbron", "Unknown capacity source"),
      );
    return {
      cpt_id: c.cptId,
      pile_size_mm: finite(c.diameterMm, "diameter"),
      pile_tip_level_m: finite(
        c.tipNapM,
        localized("puntniveau NAP", "tip level NAP"),
      ),
      frd_kn: finite(
        c.resistanceKn,
        localized("testdraagkracht", "test capacity"),
      ),
    };
  });
  const sizes = [...new Set(capacities.map((c: any) => c.pile_size_mm))],
    levels = [...new Set(capacities.map((c: any) => c.pile_tip_level_m))];
  return {
    schema: "IFCPP",
    schema_version: 5,
    application: { name: "OpenAEC IFCX reference adapter", version: "0.1.0" },
    metadata: {
      name: localized(
        "IFCX Referentieschool – TEST DRAAGKRACHT",
        "IFCX Reference School – TEST CAPACITIES",
      ),
      author: "OpenAEC",
      organization: "OpenAEC",
      created_at: null,
      modified_at: null,
      description:
        localized(
          a.warning,
          a.warning ===
            "TESTPROJECT: draagkracht fictief; sonderingsplaatsing indicatief. Geen funderingsadvies."
            ? "TEST PROJECT: synthetic capacities; indicative CPT positions. Not a foundation design."
            : a.warning,
        ) +
        localized(
          " PP-21 belastingen bronafgeleid. CPT-modelregistratie indicatief. Paalkopniveau -2 m NAP aangenomen; kosten fictief.",
          " PP-21 loads are source-derived. CPT model registration is indicative. Pile head level -2 m NAP is assumed; costs are fictitious.",
        ),
      external_references: [
        ...existing.map((e) =>
          refs(
            e.id,
            JSON.stringify({ schema: "openaec:existing-pile:1", ...e }),
          ),
        ),
        {
          source_file: "IFCX project.ifcx",
          global_id: plan.path,
          entity: "IFCX",
          description: JSON.stringify({
            status: a.status,
            cpts: a.cpts,
            capacitySource: "OpenAEC synthetic-integration-test fixture",
            existingContext: existing.length,
          }),
        },
      ],
    },
    units: {
      coordinates: "mm",
      design_loads: "kN",
      pile_tip_levels: "m",
      bearing_capacities: "kN",
      costs: "EUR",
    },
    inputs: { load_points: loads, cpts, bearing_capacities: capacities },
    settings: {
      global_cpt_selection: {
        algorithm: "quadrants",
        max_distance_m: 100,
        monopoly_distance_m: 1,
        max_angle_degrees: 120,
      },
      cpt_selection_by_load_point: {},
      pile_costs: {
        schema_version: 1,
        items: sizes.map((s) => ({
          pile_size_mm: s,
          shape: "round",
          cost_per_m3: 500,
        })),
      },
      pile_head_level_m: -2,
      viewer: {
        symbol_scale_percent: view?.symbolScalePercent ?? 100,
        foreground_layer: view?.foregroundLayer ?? "load-points",
        show_grid: view?.showGrid ?? true,
        show_tip_level_regions: view?.showTipLevelRegions ?? true,
      },
    },
    user_state: {
      pile_plans: [
        {
          id: "ifcx-test",
          name: localized(
            "PP-21 – TEST draagkracht",
            "PP-21 – TEST capacities",
          ),
          active_pile_sizes: sizes,
          active_pile_tip_levels: levels,
          selected_piles: Object.fromEntries(
            a.loads.map((l: any) => [
              l.number,
              {
                pile: {
                  pile_size_mm: l.diameterMm,
                  pile_tip_level_m_key: Math.round(l.tipNapM * 1000),
                },
                external_references: [
                  refs(
                    l.element,
                    `PP-21 paal ${l.number}; source load ${l.designLoadKn} kN; capacity synthetic-integration-test`,
                  ),
                ],
              },
            ]),
          ),
          locked_load_point_ids: [],
        },
      ],
      active_pile_plan_id: "ifcx-test",
      manual_cpt_selections: {},
    },
    import_log: [
      {
        source_file: "IFCX reference adapter",
        imported_at: null,
        sheet_name: null,
        mapped_columns: {},
        warnings: [
          a.warning,
          localized(
            "Fictieve paalkosten: 500 EUR/m3; geen projectbegroting.",
            "Fictitious pile costs: 500 EUR/m3; not a project estimate.",
          ),
        ],
      },
    ],
  };
}
/** The shared schema allows a date with or without a time; IFC wants both. */
const dateTime = (value: string): string => {
  const [, minutes, seconds = ":00"] = /^([^T]+T\d\d:\d\d)(:\d\d)?/.exec(value) ?? [];
  return minutes ? minutes + seconds : value + "T00:00:00";
};
/** Planning-only IFC4.3. Building products stay linked in persistent descriptions. */
function planner(p: Project): string {
  const projectWarning = localized(
    warning,
    "Illustrative IFCX reference project; not a construction document.",
  );
  const lines: string[] = [];
  const add = (s: string) => {
    lines.push(`#${lines.length + 1}=${s};`);
    return "#" + lines.length;
  };
  const str = (s: string) =>
    "'" +
    [...s]
      .map((c) =>
        c.charCodeAt(0) > 126
          ? "\\X2\\" +
            c.charCodeAt(0).toString(16).padStart(4, "0").toUpperCase() +
            "\\X0\\"
          : c === "'"
            ? "''"
            : c === "\\"
              ? "\\\\"
              : c,
      )
      .join("") +
    "'";
  const g = (s: string) => str(guid(s));
  const unit = add("IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.)"),
    seconds = add("IFCSIUNIT(*,.TIMEUNIT.,$,.SECOND.)"),
    units = add(`IFCUNITASSIGNMENT((${unit},${seconds}))`);
  const point = add("IFCCARTESIANPOINT((0.,0.,0.))"),
    axis = add(`IFCAXIS2PLACEMENT3D(${point},$,$)`),
    context = add(
      `IFCGEOMETRICREPRESENTATIONCONTEXT($,'Plan',3,0.00001,${axis},$)`,
    );
  const org = add("IFCORGANIZATION($,'OpenAEC',$,$,$)"),
    application = add(
      `IFCAPPLICATION(${org},'0.2','OpenAEC IFCX scheduling adapter','OPS')`,
    ),
    person = add("IFCPERSON($,'OpenAEC',$,$,$,$,$,$)"),
    party = add(`IFCPERSONANDORGANIZATION(${person},${org},$)`),
    owner = add(
      `IFCOWNERHISTORY(${party},${application},$,.NOCHANGE.,$,$,$,1793059200)`,
    );
  const project = add(
    `IFCPROJECT(${g("/project")},${owner},${str(referenceTitle(projectName(p) ?? p.manifest.projectId))},${str(projectWarning)},$,$,$,(${context}),${units})`,
  );
  const prop = (owner: string, name: string, key: string, value: string) => {
    const v = add(`IFCPROPERTYSINGLEVALUE(${str(key)},$,${value},$)`),
      set = add(`IFCPROPERTYSET(${g(owner + name)},$,${str(name)},$,(${v}))`);
    add(
      `IFCRELDEFINESBYPROPERTIES(${g(owner + name + "rel")},$,$,$,(${owner}),${set})`,
    );
  };
  prop(project, "OPS_Project", "TimeModel", `IFCLABEL('MINUTES-1')`);
  const period = add("IFCTIMEPERIOD('00:00:00','24:00:00')"),
    pattern = add(
      `IFCRECURRENCEPATTERN(.WEEKLY.,$,(1,2,3,4,5,6,7),$,$,$,$,(${period}))`,
    ),
    time = add(`IFCWORKTIME('Every day',.PREDICTED.,$,${pattern},$,$)`),
    cal = add(
      `IFCWORKCALENDAR(${g("/calendar")},$,'IFCX calendar days',$,$,$,(${time}),$,.USERDEFINED.)`,
    );
  prop(cal, "OPS_Calendar", "HoursPerDay", "IFCREAL(24.)");
  const rows = nodes(p, studioAttributes.activity),
    tasks = new Map<string, string>();
  if (!rows.length) throw Error(localized("Geen planning", "No schedule"));
  for (const n of rows) {
    const { start, endExclusive } = readAttribute(n, studioAttributes.activity);
    if (!start || !endExclusive)
      throw Error(
        localized(
          `Taak "${label(n)}" heeft geen ${[!start && "begindatum", !endExclusive && "einddatum"].filter(Boolean).join(" en ")}`,
          `Task "${label(n)}" has no ${[!start && "start date", !endExclusive && "end date"].filter(Boolean).join(" and ")}`,
        ),
      );
  }
  const starts = rows
      .map((n) => dateTime(readAttribute(n, studioAttributes.activity).start))
      .sort(),
    ends = rows
      .map((n) => dateTime(readAttribute(n, studioAttributes.activity).endExclusive))
      .sort();
  const work = add(
    `IFCWORKPLAN(${g("/workplan")},$,${str(referenceTitle(projectName(p) ?? p.manifest.projectId))},${str(projectWarning)},$,$,'2026-10-27T00:00:00',$,$,$,$,${str(starts[0])},${str(ends.at(-1)!)},.PLANNED.)`,
  );
  const schedule = add(
    `IFCWORKSCHEDULE(${g("/schedule")},$,${str(localized("IFCX werkpakketten", "IFCX work packages"))},$,$,$,'2026-10-27T00:00:00',$,$,$,$,${str(starts[0])},${str(ends.at(-1)!)},.PLANNED.)`,
  );
  add(`IFCRELAGGREGATES(${g("/schedules")},$,$,$,${work},(${schedule}))`);
  rows.forEach((n, i) => {
    const a = readAttribute(n, studioAttributes.activity);
    const minutes = (Date.parse(dateTime(a.endExclusive) + "Z") - Date.parse(dateTime(a.start) + "Z")) / 60000;
    // Only a milestone may take no time.
    if (!Number.isInteger(minutes) || minutes < 0 || (minutes === 0 && a.isMilestone !== true))
      throw Error(
        localized(
          `Ongeldig planningsvenster voor taak "${label(n)}"`,
          `Invalid schedule window for task "${label(n)}"`,
        ),
      );
    const t = add(
      `IFCTASKTIME($,.PREDICTED.,$,.ELAPSEDTIME.,'${minutes % 1440 ? `PT${minutes}M` : `P${minutes / 1440}D`}',${str(dateTime(a.start))},${str(dateTime(a.endExclusive))},$,$,$,$,$,$,.F.,$,$,$,$,$,$)`,
    );
    const task = add(
      `IFCTASK(${g(n.path)},$,${str(activityLabel(n))},${str(JSON.stringify({ status: a.status ?? n.attributes["openaec::provenance"]?.status, sourceName: label(n), ifcx: mapping(p, n), start: a.start, endExclusive: a.endExclusive }))},${a.predefinedType === "USERDEFINED" ? str(a.name) : "$"},${str(String(i + 1))},$,$,$,${a.isMilestone === true ? ".T." : ".F."},$,${t},.${a.predefinedType ?? "CONSTRUCTION"}.)`,
    );
    tasks.set(n.path, task);
    prop(task, "OPS_ManualScheduling", "ManuallyScheduled", "IFCBOOLEAN(.T.)");
    prop(
      task,
      "OPS_TaskIdentity",
      "InternalTaskId",
      `IFCLABEL(${str(n.path)})`,
    );
    add(
      `IFCRELASSIGNSTOCONTROL(${g(n.path + "cal")},$,$,$,(${task}),$,${cal})`,
    );
  });
  add(
    `IFCRELASSIGNSTOCONTROL(${g("/task-list")},$,$,$,(${[...tasks.values()].join(",")}),$,${schedule})`,
  );
  for (const n of rows)
    (projectIndex(p).predecessors.get(n.path) ?? []).forEach((d, i) => {
      if (!tasks.has(d.before))
        throw Error(localized("Ontbrekende voorganger", "Missing predecessor"));
      const lag =
        d.timeLag !== undefined
          ? `IFCDURATION(${str(d.timeLag)})`
          : d.timeLagRatio !== undefined
            ? `IFCRATIOMEASURE(${d.timeLagRatio.toFixed(6)})`
            : undefined;
      const time = lag
        ? add(`IFCLAGTIME($,.PREDICTED.,$,${lag},.${d.lagDurationType ?? "NOTDEFINED"}.)`)
        : "$";
      add(
        `IFCRELSEQUENCE(${g(n.path + "dependency" + (i || ""))},$,$,$,${tasks.get(d.before)},${tasks.get(n.path)},${time},.${d.type}.,$)`,
      );
    });
  return `ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION(('ViewDefinition [SchedulingView]'),'2;1');\nFILE_NAME('referentieschool.ifc','2026-10-27T00:00:00',('OpenAEC'),('OpenAEC'),'IFCX reference','OpenAEC','');\nFILE_SCHEMA(('IFC4X3_ADD2'));\nENDSEC;\nDATA;\n${lines.join("\n")}\nENDSEC;\nEND-ISO-10303-21;\n`;
}
