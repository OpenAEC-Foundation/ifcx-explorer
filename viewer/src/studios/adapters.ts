import {referenceLabel} from "../reference-label";
import { existingPiles } from "./pile-context";
import { label, physicalTarget, type Project, type Node } from "../project";
export type Studio = "planner" | "calc" | "pile";
export type StudioFile = {
  name: string;
  contents: string;
  mediaType: string;
  warning: string;
};
const nodes = (p: Project, key: string) =>
  Object.values(p.nodes).filter((n) => n.attributes[key]);
const mapping = (p: Project, n: Node) => ({
  project: p.manifest.projectId,
  document: n.path,
  elements: p.links
    .filter(
      (l) =>
        l.source === n.path &&
        !!p.nodes[l.target]?.attributes["openaec::element"],
    )
    .map((l) => l.target),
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
    throw Error(`Ongeldige ${name}`);
  return n;
};
const warning =
  "Illustratief IFCX-referentieproject; geen uitvoeringsdocument.";
export function studioFile(studio: Studio, p: Project): StudioFile {
  if (studio === "planner")
    return {
      name: "referentieschool.ifc",
      mediaType: "application/x-step",
      contents: planner(p),
      warning:
        "Illustratieve planning; bronvensters handmatig vastgezet, einddatum exclusief.",
    };
  if (studio === "calc")
    return {
      name: "referentieschool.ifcCalc",
      mediaType: "application/json",
      contents: JSON.stringify(calc(p), null, 2),
      warning:
        "Voorbeeldbegroting met fictieve tarieven; uitsluitend directe kosten.",
    };
  return {
    name: "referentieschool-TEST.ifcpp",
    mediaType: "application/json",
    contents: JSON.stringify(pile(p), null, 2),
    warning:
      "TESTPROJECT: draagkracht fictief; sonderingsplaatsing indicatief. Geen funderingsadvies.",
  };
}
function calc(p: Project) {
  const rows = [...nodes(p, "openaec::cost"), ...nodes(p, "openaec::estimate")];
  const items = rows.map((n, i) => {
    const c =
        n.attributes["openaec::estimate"] ?? n.attributes["openaec::cost"],
      q = p.nodes[c.quantity]?.attributes["openaec::quantity"],
      target = physicalTarget(p, n.path);
    if (!q || !target) throw Error("Kostenpost zonder modelkoppeling");
    const quantity = finite(q.value, "hoeveelheid"),
      rate = finite(c.rate ?? c.rateEurPerKg, "tarief"),
      total = finite(c.total ?? c.totalEur, "bedrag");
    if (Math.round(quantity * rate * 100) !== Math.round(total * 100))
      throw Error("Kostenpost met afwijkend bedrag");
    const exportRate = quantity > 0 ? total / quantity : rate;
    return {
      id: n.path,
      parentId: null,
      sortOrder: i,
      code: String(i + 1),
      description: referenceLabel(p,p.nodes[target]),
      unit: q.unit,
      quantity,
      materialPrice: null,
      laborPrice: null,
      unitPrice: exportRate,
      total,
      isCollapsed: false,
      depth: 0,
      notes: JSON.stringify({
        status: "example",
        sourceName: label(p.nodes[target]),
        sourceRate: rate,
        sourceQuantity: quantity,
        sourceRoundedAmount: total,
        rounding:
          "Native rate = rounded IFCX line amount / source quantity; original rate retained here.",
        ifcx: { project: "/project", document: n.path, elements: [target] },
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
    version: "2.2.0",
    schedule: {
      id: "/cost",
      name: "IFCX Referentieschool – voorbeeldbegroting",
      description: warning,
      status: "DRAFT",
      predefinedType: "ESTIMATE",
      currency: "EUR",
      projectName: label(p.nodes["/project"]),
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
  const a =
    p.nodes["/ground/pile-plan-integration"]?.attributes[
      "openaec::pilePlanInput"
    ];
  if (
    !a ||
    a.status !== "synthetic-integration-test" ||
    !Array.isArray(a.loads) ||
    !Array.isArray(a.cpts) ||
    !Array.isArray(a.capacities)
  )
    throw Error("Gecontroleerde paalinvoer ontbreekt");
  const existing = existingPiles(p);
  const refs = (id: string, description: string) => ({
    source_file: "IFCX project.ifcx",
    global_id: id,
    entity: "IfcPile",
    description,
  });
  const loads = a.loads.map((l: any) => {
    if (
      p.nodes[l.element]?.attributes["openaec::pile"]?.status !== "planned" ||
      l.status !== "source-derived"
    )
      throw Error("Ongeldige nieuwe paal");
    return {
      id: finite(l.number, "paalnummer"),
      name: `PP-21 paal ${l.number}`,
      x_mm: finite(l.xMm, "X"),
      y_mm: finite(l.yMm, "Y"),
      design_load_kn: finite(l.designLoadKn, "belasting"),
    };
  });
  if (
    new Set(loads.map((l: any) => l.id)).size !== loads.length ||
    !loads.length
  )
    throw Error("Dubbele of ontbrekende palen");
  const cpts = a.cpts.map((c: any) => {
    if (c.status !== "indicative-registration-test")
      throw Error("Sonderingsstatus ontbreekt");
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
      throw Error("Onbekende draagkrachtbron");
    return {
      cpt_id: c.cptId,
      pile_size_mm: finite(c.diameterMm, "diameter"),
      pile_tip_level_m: finite(c.tipNapM, "puntniveau NAP"),
      frd_kn: finite(c.resistanceKn, "testdraagkracht"),
    };
  });
  const sizes = [...new Set(capacities.map((c: any) => c.pile_size_mm))],
    levels = [...new Set(capacities.map((c: any) => c.pile_tip_level_m))];
  return {
    schema: "IFCPP",
    schema_version: 5,
    application: { name: "OpenAEC IFCX reference adapter", version: "0.1.0" },
    metadata: {
      name: "IFCX Referentieschool – TEST DRAAGKRACHT",
      author: "OpenAEC",
      organization: "OpenAEC",
      created_at: null,
      modified_at: null,
      description:
        a.warning +
        " PP-21 belastingen bronafgeleid. CPT-modelregistratie indicatief. Paalkopniveau -2 m NAP aangenomen; kosten fictief.",
      external_references: [
        ...existing.map((e) =>
          refs(
            e.id,
            JSON.stringify({ schema: "openaec:existing-pile:1", ...e }),
          ),
        ),
        {
          source_file: "IFCX project.ifcx",
          global_id: "/ground/pile-plan-integration",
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
        symbol_scale_percent: 100,
        foreground_layer: "load-points",
        show_grid: true,
        show_tip_level_regions: true,
      },
    },
    user_state: {
      pile_plans: [
        {
          id: "ifcx-test",
          name: "PP-21 – TEST draagkracht",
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
          "Fictieve paalkosten: 500 EUR/m3; geen projectbegroting.",
        ],
      },
    ],
  };
}
/** Planning-only IFC4.3. Building products stay linked in persistent descriptions. */
function planner(p: Project): string {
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
    `IFCPROJECT(${g("/project")},${owner},${str(label(p.nodes["/project"]))},${str(warning)},$,$,$,(${context}),${units})`,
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
  const rows = nodes(p, "openaec::activity"),
    tasks = new Map<string, string>();
  const starts = rows
      .map((n) => n.attributes["openaec::activity"].start)
      .sort(),
    ends = rows
      .map((n) => n.attributes["openaec::activity"].endExclusive)
      .sort();
  if (!rows.length) throw Error("Geen planning");
  const work = add(
    `IFCWORKPLAN(${g("/workplan")},$,${str(label(p.nodes["/project"]))},${str(warning)},$,$,'2026-10-27T00:00:00',$,$,$,$,${str(starts[0] + "T00:00:00")},${str(ends.at(-1) + "T00:00:00")},.PLANNED.)`,
  );
  const schedule = add(
    `IFCWORKSCHEDULE(${g("/schedule")},$,'IFCX werkpakketten',$,$,$,'2026-10-27T00:00:00',$,$,$,$,${str(starts[0] + "T00:00:00")},${str(ends.at(-1) + "T00:00:00")},.PLANNED.)`,
  );
  add(`IFCRELAGGREGATES(${g("/schedules")},$,$,$,${work},(${schedule}))`);
  rows.forEach((n, i) => {
    const a = n.attributes["openaec::activity"];
    const days = (Date.parse(a.endExclusive) - Date.parse(a.start)) / 86400000;
    if (!Number.isInteger(days) || days <= 0)
      throw Error("Ongeldig planningsvenster");
    const t = add(
      `IFCTASKTIME($,.PREDICTED.,$,.ELAPSEDTIME.,'P${days}D',${str(a.start + "T00:00:00")},${str(a.endExclusive + "T00:00:00")},$,$,$,$,$,$,.F.,$,$,$,$,$,$)`,
    );
    const task = add(
      `IFCTASK(${g(n.path)},$,${str(label(n))},${str(JSON.stringify({ status: a.status, ifcx: mapping(p, n), start: a.start, endExclusive: a.endExclusive }))},$,${str(String(i + 1))},$,$,$,.F.,$,${t},.CONSTRUCTION.)`,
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
  for (const n of rows) {
    const prev = n.attributes["openaec::activity"].predecessor;
    if (prev) {
      if (!tasks.has(prev)) throw Error("Ontbrekende voorganger");
      add(
        `IFCRELSEQUENCE(${g(n.path + "dependency")},$,$,$,${tasks.get(prev)},${tasks.get(n.path)},$,.FINISH_START.,$)`,
      );
    }
  }
  return `ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION(('ViewDefinition [SchedulingView]'),'2;1');\nFILE_NAME('referentieschool.ifc','2026-10-27T00:00:00',('OpenAEC'),('OpenAEC'),'IFCX reference','OpenAEC','');\nFILE_SCHEMA(('IFC4X3_ADD2'));\nENDSEC;\nDATA;\n${lines.join("\n")}\nENDSEC;\nEND-ISO-10303-21;\n`;
}
