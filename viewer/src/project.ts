import {
  canonicalAttributeKey,
  validateStudioAttribute,
  readAttribute,
  studioAttributes,
} from "./studio-attributes";
import { validateSpaceContext, validateSpaceRegistration } from "./room-links";
import {
  validateEnvironmentalReport,
  validateVentilationBalance,
} from "./environmental-report";
import { validateStructuralSourceReport } from "./structural-source-report";
import { validateStructuralReport } from "./structural-report";
import { validateCadPreview } from "./cad-state";
import { elementBodies } from "./placement";
import { ifcClass } from "./ifc-classes";
import {
  assignedMaterials,
  elementCategory,
  elementPile,
  elementStorey,
  elementType,
  isElement,
  isStorey,
  legacyElement,
  materialLayerSet,
  referenceCategory,
  referenceElementRole,
  referencePhase,
} from "./model-elements";
export type Node = {
  path: string;
  /** Includes what the node gets from its bases; the loader composes that. */
  attributes: Record<string, any>;
  children?: Record<string, string | null>;
  inherits?: Record<string, string | null>;
};
/** Package schemas are data too; the viewer independently checks every shape it consumes. */
export function validateProjection(project: Project): void {
  const fail = (where: string): never => {
    throw new Error(`Ongeldige viewer-invoer: ${where}`);
  };
  const record = (v: any, where: string) => {
    if (!v || typeof v !== "object" || Array.isArray(v)) fail(where);
    return v;
  };
  const finite = (v: any, where: string) => {
    if (typeof v !== "number" || !Number.isFinite(v)) fail(where);
  };
  const text = (v: any, where: string) => {
    if (typeof v !== "string") fail(where);
  };
  const vector = (v: any, size: number, where: string) => {
    if (!Array.isArray(v) || v.length !== size) fail(where);
    v.forEach((x: any) => finite(x, where));
  };
  const target = (path: any, kind: string, where: string) => {
    if (
      typeof path !== "string" ||
      !Object.hasOwn(project.nodes, path) ||
      !readAttribute(project.nodes[path], kind)
    )
      fail(`${where}: verwacht ${kind}`);
  };
  const specs: Record<
    string,
    {
      numbers?: string[];
      strings?: string[];
      optionalNumbers?: string[];
      optionalStrings?: string[];
    }
  > = {
    "openaec::member": {
      numbers: ["lengthMm", "massKgPerM"],
      strings: ["profile", "status"],
    },
    "openaec::analysisMember": {
      numbers: ["lengthMm"],
      strings: ["profile", "start", "end"],
    },
    "openaec::calculation": {
      numbers: ["unityCheck"],
      strings: ["method", "combination", "status"],
    },
    "openaec::result": {
      numbers: ["value"],
      strings: ["unit", "combination", "status"],
    },
    "openaec::provenance": {
      strings: ["status", "note"],
      optionalStrings: ["sourceClass", "representation"],
    },
    "openaec::source": { strings: ["document"] },
    "openaec::space": {
      numbers: ["areaM2"],
      strings: ["number", "use", "storey", "boundaryStatus"],
    },
    "openaec::spatial": { strings: ["kind"] },
    "openaec::formula": {
      numbers: ["value"],
      strings: ["expression", "unit", "status", "assumption"],
    },
    "openaec::drawing": {
      numbers: ["axis", "valueM"],
      strings: ["name", "kind", "layout", "unit"],
    },
    "openaec::analysisContext": { strings: ["note", "status"] },
    "openaec::assessment": { strings: ["note", "status"] },
    "openaec::annotation": {
      strings: ["kind"],
      optionalStrings: ["status", "unit", "positionStatus"],
    },
    "openaec::measurement": {
      numbers: ["value"],
      optionalNumbers: ["precisionMm", "meshToleranceMm"],
      strings: ["unit", "method"],
    },
  };
  const pilePlanViews = new Set<string>();
  const drawingEvidence = new Map<string, Set<string>>();
  const nativeDrawingRoots = Object.entries(project.cadSources ?? {})
    .filter(([, source]) => source.rich)
    .map(([root]) => root);
  for (const node of Object.values(project.nodes)) {
    const attrs = node.attributes,
      where = node.path;
    if (Object.hasOwn(attrs, "openaec::spaceRegistration"))
      validateSpaceRegistration(project, attrs["openaec::spaceRegistration"]);
    if (Object.hasOwn(attrs, "openaec::spaceContext"))
      validateSpaceContext(project, where, attrs["openaec::spaceContext"]);
    if (Object.hasOwn(attrs, "openaec::environmentalReport"))
      validateEnvironmentalReport(
        project,
        where,
        attrs["openaec::environmentalReport"],
      );
    if (Object.hasOwn(attrs, "openaec::ventilationBalance"))
      validateVentilationBalance(project, attrs["openaec::ventilationBalance"]);
    if (Object.hasOwn(attrs, "openaec::structuralSourceReport"))
      validateStructuralSourceReport(project, node.path, attrs["openaec::structuralSourceReport"]);
    if (Object.hasOwn(attrs, "openaec::structuralReport"))
      validateStructuralReport(project, attrs["openaec::structuralReport"]);
    // Rich drawings never enter the host's limited SVG renderer. Their CAD
    // geometry is validated by the pinned native reader before Studio opens.
    // Keep host-consumed metadata and relations checked for every node.
    const drawingRef = attrs["openaec::drawingRef"];
    const nativeOnly =
      drawingRef !== undefined
        ? project.cadSources?.[drawingRef]?.rich === true
        : nativeDrawingRoots.some(
            (root) => where === root || where.startsWith(root + "/"),
          );

    if (!nativeOnly && Object.hasOwn(attrs, "ifccad::geom::placement")) {
      const p = record(attrs["ifccad::geom::placement"], where);
      for (const key of ["origin", "xAxis", "yAxis"]) vector(p[key], 3, where);
      if (
        (p.origin.some((x: number) => x !== 0) &&
          !Object.hasOwn(attrs, "ifccad::text")) ||
        p.origin[2] !== 0 ||
        p.xAxis.some((x: number, i: number) => x !== [1, 0, 0][i]) ||
        p.yAxis.some((x: number, i: number) => x !== [0, 1, 0][i])
      )
        throw new Error(
          `${where}: IFCCAD-plaatsing buiten het ondersteunde XY-identiteitsvlak.`,
        );
    }
    if (Object.hasOwn(attrs, "openaec::cadPreview"))
      validateCadPreview(attrs["openaec::cadPreview"], project, where);
    if (!nativeOnly && Object.hasOwn(attrs, "ifccad::text")) {
      const t = record(attrs["ifccad::text"], where);
      record(t.layout, where);
      finite(t.layout.height, where);
      if (t.layout.height <= 0 || !Array.isArray(t.content)) fail(where);
      t.content.forEach((r: any) => text(record(r, where).text, where));
    }
    if (!nativeOnly && Object.hasOwn(attrs, "ifccad::dimension")) {
      const d = record(
        record(attrs["ifccad::dimension"], where).definition,
        where,
      );
      if (!["linear", "aligned"].includes(d.kind)) fail(where);
      vector(d.firstPoint, 3, where);
      vector(d.secondPoint, 3, where);
      vector(d.dimensionLinePoint, 2, where);
      if (d.kind === "linear") finite(d.directionAngle, where);
    }
    if (!nativeOnly && Object.hasOwn(attrs, "ifccad::hatch")) {
      const h = record(attrs["ifccad::hatch"], where);
      if (!Array.isArray(h.loops) || !h.loops.length) fail(where);
      h.loops.forEach((l: any) => {
        const b = record(record(l, where).boundary, where);
        if (
          b.kind !== "polyline" ||
          !Array.isArray(b.vertices) ||
          b.vertices.length < 3
        )
          fail(where);
        b.vertices.forEach((v: any) => vector(v, 2, where));
      });
    }
    if (Object.hasOwn(attrs, "openaec::label"))
      text(attrs["openaec::label"], `${where}: label`);
    // Indexes include present attributes, including null; reject malformed
    // consumed records before publishing the project to any domain panel.
    for (const key of [
      "openaec::system",
      "openaec::pile",
      "openaec::foundation",
      "openaec::appearance",
      "openaec::coverage",
    ])
      if (Object.hasOwn(attrs, key)) record(attrs[key], `${where}: ${key}`);
    if (Object.hasOwn(attrs, "openaec::bounds")) {
      const bounds = attrs["openaec::bounds"];
      if (!Array.isArray(bounds) || bounds.length !== 2)
        fail(`${where}: bounds`);
      bounds.forEach((v: any) => vector(v, 3, `${where}: bounds`));
      if (bounds[0].some((x: number, i: number) => x > bounds[1][i]))
        fail(`${where}: bounds`);
    }
    for (const attribute of Object.keys(attrs)) {
      const key = canonicalAttributeKey(node, attribute);
      if (key !== attribute && Object.hasOwn(attrs, key)) continue;
      validateStudioAttribute(node, key, fail);
      if (!Object.hasOwn(specs, key)) continue;
      const spec = specs[key];
      const input = readAttribute(node, key);
      if (input !== undefined) {
        const value = record(input, `${where}: ${key}`);
        for (const field of spec.numbers ?? [])
          finite(value[field], `${where}: ${key}.${field}`);
        for (const field of spec.strings ?? [])
          text(value[field], `${where}: ${key}.${field}`);
        for (const field of spec.optionalNumbers ?? [])
          if (value[field] !== undefined)
            finite(value[field], `${where}: ${key}.${field}`);
        for (const field of spec.optionalStrings ?? [])
          if (value[field] !== undefined)
            text(value[field], `${where}: ${key}.${field}`);
      }
    }
    const planView = readAttribute(node, studioAttributes.pilePlanView);
    if (planView !== undefined) {
      const context = `${where}: ${studioAttributes.pilePlanView}`;
      const view = record(planView, context);
      const plan = project.nodes[view.plan];
      if (!readAttribute(plan, studioAttributes.pilePlan) && !readAttribute(plan, studioAttributes.pilePlanInput))
        fail(`${context}.plan`);
      if (pilePlanViews.has(view.plan)) fail(`${context}.plan: ${view.plan}`);
      pilePlanViews.add(view.plan);
      if (view.symbolScalePercent < 10 || view.symbolScalePercent > 200)
        fail(`${context}.symbolScalePercent`);
    }
    if (Object.hasOwn(attrs, "openaec::analysisNode")) {
      const a = record(attrs["openaec::analysisNode"], where);
      vector(a.position, 2, `${where}: position`);
    }
    if (attrs["openaec::analysisMember"])
      for (const field of ["start", "end"])
        target(
          attrs["openaec::analysisMember"][field],
          "openaec::analysisNode",
          `${where}: ${field}`,
        );
    const olderElement = legacyElement(node);
    if (olderElement) {
      for (const key of ["sourceClass", "category", "storey", "role", "phase", "representation"] as const)
        text(olderElement[key], where);
      target(olderElement.storey, "openaec::spatial", where);
      if (!Array.isArray(olderElement.materials)) fail(where);
      olderElement.materials.forEach((r) => target(r, "openaec::material", where));
      if (olderElement.type !== undefined) target(olderElement.type, "openaec::type", where);
      if (olderElement.materialSet !== undefined)
        target(olderElement.materialSet, "openaec::materialLayers", where);
    }
    for (const key of [referenceElementRole, referenceCategory, referencePhase])
      if (Object.hasOwn(attrs, key)) text(attrs[key], where);
    if (Object.hasOwn(attrs, referenceElementRole) && elementStorey(project, node) === null)
      fail(String(where) + ": multiple storeys");
    if (Object.hasOwn(attrs, elementType)) target(attrs[elementType], "openaec::type", where);
    if (Object.hasOwn(attrs, materialLayerSet)) target(attrs[materialLayerSet], "openaec::materialLayers", where);
    if (Object.hasOwn(attrs, assignedMaterials)) {
      if (!Array.isArray(attrs[assignedMaterials])) fail(where);
      attrs[assignedMaterials].forEach((r: unknown) => target(r, "openaec::material", where));
    }
    if (Object.hasOwn(attrs, "openaec::materialLayers")) {
      const layers = record(attrs["openaec::materialLayers"], where).layers;
      if (!Array.isArray(layers)) fail(where);
      for (const value of layers) {
        const layer = record(value, where);
        target(layer.material, "openaec::material", where);
        finite(layer.thicknessM, where);
      }
    }
    if (attrs["openaec::space"])
      target(attrs["openaec::space"].storey, "openaec::spatial", where);
    if (attrs["openaec::system"]) {
      const s = record(attrs["openaec::system"], where);
      if (!Array.isArray(s.members)) fail(where);
      s.members.forEach((r: any) => {
        if (typeof r !== "string" || !isPhysical(project.nodes[r])) fail(where);
      });
    }
    if (attrs["openaec::pile"]) {
      const p = record(attrs["openaec::pile"], where);
      text(p.status, where);
      for (const key of ["tipNapM", "scheduledLengthM", "diameterMm"])
        if (p[key] !== undefined) finite(p[key], where);
    }
    if (attrs["openaec::coverage"]) {
      const c = record(attrs["openaec::coverage"], where);
      if (!Array.isArray(c.issues)) fail(where);
      c.issues.forEach((i: any) => {
        record(i, where);
        text(i.code, where);
        text(i.note, where);
      });
    }
    if (attrs["openaec::spatial"]?.elevationM !== undefined)
      finite(attrs["openaec::spatial"].elevationM, where);
    if (attrs["openaec::drawing"]) {
      const d = attrs["openaec::drawing"];
      if (![0, 1, 2].includes(d.axis)) fail(where);
      target(d.layout, "ifccad::layout", where);
    }
    if (Object.hasOwn(attrs, "openaec::drawingRef"))
      target(attrs["openaec::drawingRef"], "openaec::drawing", where);
    if (Object.hasOwn(attrs["openaec::annotation"] ?? {}, "drawingCorrespondence")) {
      const evidence = drawingCorrespondence(project, where) ??
        fail(`${where}: drawingCorrespondence`);
      drawingEvidence.set(where, new Set(evidence.candidates.map((item) => item.target)));
    }
    if (attrs["openaec::provenance"]?.source !== undefined)
      target(attrs["openaec::provenance"].source, "openaec::source", where);
    if (attrs["openaec::appearance"]) {
      const a = record(attrs["openaec::appearance"], where);
      vector(a.color, 3, where);
      finite(a.opacity, where);
    }
    const profile = readAttribute(node, studioAttributes.cptProfile);
    if (profile) {
      const s = record(profile, where);
      if (s.groundElevationM != null) finite(s.groundElevationM, where);
      if (
        !Array.isArray(s.samples) ||
        !Array.isArray(s.units) ||
        s.units.length !== 3
      )
        fail(where);
      s.units.forEach((u: any) => text(u, where));
      s.samples.forEach((p: any) => vector(p, 3, where));
    }
    if (attrs["openaec::foundation"]) {
      const { piles, soundings } = attrs["openaec::foundation"];
      if (!Array.isArray(piles) || !Array.isArray(soundings)) fail(where);
      piles.forEach((r: any) => {
        if (!elementPile(project.nodes[r])) fail(`${where}: piles`);
      });
      soundings.forEach((r: any) => target(r, studioAttributes.cptProfile, where));
    }
    const item = readAttribute(node, studioAttributes.costItem);
    const estimate = readAttribute(node, studioAttributes.estimateItem);
    if (item && estimate) fail(`${where}: costItem + estimateItem`);
    const cost = item ?? estimate;
    if (cost) {
      target(
        cost.quantity,
        "openaec::quantity",
        `${where}: quantity`,
      );
      const reaches = (source: string, relation: string) =>
        (projectIndex(project).outgoing.get(source) ?? []).some(
          (l) => l.relation === relation && isPhysical(project.nodes[l.target]),
        );
      // An estimate may stand on its own, but not leave open which measured element it prices.
      if (!reaches(where, "costs") && reaches(cost.quantity, "quantifies"))
        fail(`${where}: costs vereist een modelobject`);
    }
    const activity = readAttribute(node, studioAttributes.activity);
    if (activity?.predecessor !== undefined)
      target(
        activity.predecessor,
        studioAttributes.activity,
        `${where}: predecessor`,
      );
    const sequence = readAttribute(node, studioAttributes.sequence);
    for (const field of sequence ? ["relatingProcess", "relatedProcess"] : [])
      target(sequence[field], studioAttributes.activity, `${where}: ${field}`);
    if (attrs["openaec::source"]) {
      const pages = attrs["openaec::source"].pages;
      if (
        !Array.isArray(pages) ||
        pages.some((n: any) => !Number.isInteger(n) || n < 1)
      )
        fail(`${where}: pages`);
    }
    if (!nativeOnly && Object.hasOwn(attrs, "ifccad::geom::lineSegment")) {
      const line = record(attrs["ifccad::geom::lineSegment"], where);
      vector(line.start, 3, `${where}: start`);
      vector(line.end, 3, `${where}: end`);
    }
    if (!nativeOnly && Object.hasOwn(attrs, "ifccad::geom::planarPolyline")) {
      const p = record(attrs["ifccad::geom::planarPolyline"], where);
      if (!Array.isArray(p.vertices) || p.vertices.length < 2) fail(where);
      p.vertices.forEach((v: any) => vector(v, 2, where));
      if (p.closed !== undefined && typeof p.closed !== "boolean") fail(where);
      if (p.bulges !== undefined || p.widths !== undefined)
        fail(`${where}: gebogen/brede polylijnen worden nog niet ondersteund`);
    }
  }
  elementBodies(project);
  const linkedDrawingEvidence = new Map<string, Set<string>>();
  for (const link of project.links) {
    if (link.relation !== "drawingCandidate" && link.relation !== "depicts") continue;
    const declared = drawingEvidence.get(link.source);
    if (link.relation === "drawingCandidate" && !declared?.has(link.target))
      fail(`${link.source}: ${link.relation}`);
    if (declared?.has(link.target)) {
      const linked = linkedDrawingEvidence.get(link.source) ?? new Set<string>();
      linked.add(link.target);
      linkedDrawingEvidence.set(link.source, linked);
    }
  }
  for (const [source, declared] of drawingEvidence)
    if (linkedDrawingEvidence.get(source)?.size !== declared.size)
      fail(`${source}: drawingCorrespondence zonder bijbehorende relatie`);
  // A relation used by a panel must actually point at that panel's supported record type.
  const kinds: Record<string, string> = {
    depicts: "ifccad::geom::lineSegment",
    analyses: "openaec::analysisMember",
    checks: "openaec::calculation",
    quantifies: "openaec::quantity",
    costs: studioAttributes.costItem,
    schedules: studioAttributes.activity,
    documents: "openaec::source",
    sourceCheck: "openaec::calculation",
    calculates: "openaec::formula",
    reports: "openaec::structuralReport",
  };
  for (const link of project.links)
    if (kinds[link.relation] && isPhysical(project.nodes[link.target]))
      link.relation === "depicts" &&
      ((project.cadSources?.[
        project.nodes[link.source]?.attributes["openaec::drawingRef"]
      ]?.rich === true &&
        project.nodes[link.source]?.attributes["ifccad::entity"]) ||
        [
          "ifccad::geom::planarPolyline",
          "ifccad::text",
          "ifccad::hatch",
          "ifccad::dimension",
        ].some((k) => project.nodes[link.source]?.attributes[k]))
        ? undefined
        : link.relation === "costs" &&
            readAttribute(project.nodes[link.source], studioAttributes.estimateItem)
          ? target(link.source, studioAttributes.estimateItem, link.source)
          : link.relation === "reports" && project.nodes[link.source]?.attributes["openaec::structuralSourceReport"]
            ? target(link.source, "openaec::structuralSourceReport", link.source)
          : target(
              link.source,
              kinds[link.relation],
              `${link.source}: ${link.relation}`,
            );
}
export type Project = {
  cadSources?: Record<string, import("./native-cad").NativeCadDescriptor>;
  manifest: { projectId: string };
  documents: string[];
  /** OpenAEC schema versions the opened package names itself. */
  schemaVersions?: string[];
  nodes: Record<string, Node>;
  links: { source: string; target: string; relation: string }[];
  warnings: { code: string; message: string; node: string | null }[];
};
export function physicalObjects(p: Project): Node[] {
  return projectIndex(p).physical;
}
export function compareDrawingLabels(a: Node, b: Node, locale: string): number {
  return label(a).localeCompare(label(b), locale, { numeric: true });
}
export function drawingSheets(p: Project, locale: string): Node[] {
  const sheets = projectIndex(p).byAttribute.get("openaec::drawing") ?? [];
  return [...sheets].sort((a, b) => compareDrawingLabels(a, b, locale));
}
/** The tabs that stand on their own data, in the order of the page, with what they show. */
const recordTabs: [string, (index: ReturnType<typeof projectIndex>) => boolean | undefined][] = [
  ["spaces", (index) => index.byAttribute.has("openaec::space")],
  ["systems", (index) => index.byAttribute.has("openaec::system")],
  ["foundation", (index) => !!index.piles.length || index.byAttribute.has(studioAttributes.cptProfile)],
  ["checks", (index) =>
    ["calculation", "result", "structuralReport", "structuralSourceReport", "environmentalReport"]
      .some((name) => index.byAttribute.has(`openaec::${name}`))],
  ["cost", (index) =>
    index.byAttribute.has(studioAttributes.estimateItem) || index.byAttribute.has(studioAttributes.costItem)],
  ["planning", (index) => index.byAttribute.has(studioAttributes.activity)],
];
/** Where a package opens, or nothing when no tab has something of it to show. */
export function projectPresentation(p: Project, locale: string) {
  const physical = physicalObjects(p);
  const firstSheet = drawingSheets(p, locale)[0];
  const index = projectIndex(p);
  const shaped = physical.some((n) => elementBodies(p).has(n.path));
  const tab = shaped
    ? "model"
    : firstSheet
      ? "drawing"
      : (recordTabs.find(([, has]) => has(index))?.[0] ?? (physical.length ? "model" : undefined));
  if (!tab) return;
  const wall = physical.find(
    (n) => n.attributes["usd::usdgeom::mesh"] && n.attributes["bsi::ifc::class"]?.code === "IfcWall",
  );
  return {
    kind: physical.length ? "building" : firstSheet ? "drawings" : "records",
    tab,
    shaped,
    initialSelection: (wall ?? physical[0] ?? firstSheet)?.path ?? "",
    initialSheet: firstSheet?.path ?? "",
  };
}
/** What a package holds, most frequent first: IFC classes, and the first attribute of what has none. */
export function packageContents(p: Project): [string, number][] {
  const counts = new Map<string, number>();
  for (const n of Object.values(p.nodes)) {
    const name = ifcClass(n) ?? Object.keys(n.attributes)[0];
    if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1]);
}
/** The name a package gives its project; files of the studios keep it in different places. */
export function projectName(p: Project): string | undefined {
  if (p.nodes["/project"]) return label(p.nodes["/project"]);
  const index = projectIndex(p).byAttribute;
  const named = [
    ...(index.get("bsi::ifc::class") ?? []).filter((n) => ifcClass(n) === "IfcProject").map(label),
    ...(index.get("openaec::planning::workplan") ?? []).map((n) => n.attributes["openaec::planning::workplan"]?.name),
  ];
  return named.find((name) => typeof name === "string" && !p.nodes[name]);
}
export function relatedObjects(
  p: Project,
  path: string,
  relation: string,
): Node[] {
  return [
    ...new Set(
      (projectIndex(p).incoming.get(path) ?? [])
        .filter((l) => l.relation === relation)
        .map((l) => l.source),
    ),
  ].map((k) => p.nodes[k]);
}
export type DrawingCorrespondence = {
  kind: "difference" | "alternatives" | "model-parts" | "drawing-part";
  reason: string;
  sourceHandle: number;
  candidates: { target: string; note: string }[];
};
export function drawingCorrespondence(
  p: Project,
  source: string,
): DrawingCorrespondence | undefined {
  const attrs = p.nodes[source]?.attributes;
  const evidence = attrs?.["openaec::annotation"]?.drawingCorrespondence;
  if (
    !evidence ||
    !attrs?.["ifccad::entity"] ||
    !p.nodes[attrs["openaec::drawingRef"]]?.attributes["openaec::drawing"] ||
    !["difference", "alternatives", "model-parts", "drawing-part"].includes(
      evidence.kind,
    ) ||
    typeof evidence.reason !== "string" ||
    !Number.isSafeInteger(evidence.sourceHandle) ||
    evidence.sourceHandle <= 0 ||
    !Array.isArray(evidence.candidates) ||
    !evidence.candidates.length ||
    !evidence.candidates.every(
      (c: any) =>
        typeof c?.target === "string" &&
        isPhysical(p.nodes[c.target]) &&
        typeof c.note === "string",
    )
  )
    return;
  const plural =
    evidence.kind === "alternatives" || evidence.kind === "model-parts";
  const targets = new Set(
    evidence.candidates.map(
      (candidate: { target: string }) => candidate.target,
    ),
  );
  if (
    (plural && targets.size < 2) ||
    targets.size !== evidence.candidates.length
  )
    return;
  return evidence;
}
/** One destination per sheet; individual CAD entities remain attached to that destination. */
export function drawingTargets(p: Project, selected: string) {
  const sheets = new Map<string, string[]>();
  const representations = new Map(
    [...relatedObjects(p, selected, "depicts"), ...relatedObjects(p, selected, "drawingCandidate")]
      .map((n) => [n.path, n]),
  );
  if (p.nodes[selected]?.attributes["openaec::space"])
    for (const n of relatedObjects(p, selected, "annotates"))
      representations.set(n.path, n);
  for (const n of representations.values()) {
    const sheet = n.attributes["openaec::drawingRef"] ?? n.path;
    if (!p.nodes[sheet]?.attributes["openaec::drawing"]) continue;
    const entities = sheets.get(sheet) ?? [];
    entities.push(n.path);
    sheets.set(sheet, entities);
  }
  return [...sheets].map(([sheet, entities]) => ({ sheet, entities }));
}
/** The embedded IFCPP adapter opens one plan. Never pick an arbitrary variant. */
export function singlePilePlan(p: Project): Node | undefined {
  const plans = projectIndex(p).byAttribute.get(studioAttributes.pilePlanInput);
  return plans?.length === 1 ? plans[0] : undefined;
}

export function costItems(p: Project): Node[] {
  const index = projectIndex(p).byAttribute;
  return [
    ...(index.get(studioAttributes.costItem) ?? []),
    ...(index.get(studioAttributes.estimateItem) ?? []),
  ];
}
export function costLinkTarget(
  p: Project,
  selected: string,
  relation: "quantifies" | "costs",
) {
  const node = relatedObjects(p, selected, relation)[0];
  if (!node) return;
  const cost =
    readAttribute(node, studioAttributes.costItem) ?? readAttribute(node, studioAttributes.estimateItem);
  const quantity: string =
    relation === "quantifies" ? node.path : cost?.quantity;
  const row =
    relation === "costs"
      ? node
      : costItems(p).find(
          (n) =>
            (readAttribute(n, studioAttributes.costItem) ?? readAttribute(n, studioAttributes.estimateItem))
              .quantity === quantity &&
            (projectIndex(p).outgoing.get(n.path) ?? []).some(
              (l) => l.relation === "costs" && l.target === selected,
            ),
        );
  return { detail: node.path, ...(row ? { row: row.path } : {}), quantity };
}
export function costTotal(p: Project): number {
  return (
    Math.round(
      [...new Set(costItems(p))].reduce(
        (sum, n) =>
          sum +
          (readAttribute(n, studioAttributes.costItem)?.totalEur ??
            readAttribute(n, studioAttributes.estimateItem)?.total ??
            0),
        0,
      ) * 100,
    ) / 100
  );
}
export function triangleMesh(n: Node): { points: number[][]; indices: number[] } {
  const mesh = n.attributes["usd::usdgeom::mesh"];
  if (!mesh) throw new Error(`${n.path}: mesh ontbreekt`);
  if (
    !Array.isArray(mesh.points) ||
    !mesh.points.length ||
    mesh.points.some(
      (p: any) =>
        !Array.isArray(p) ||
        p.length !== 3 ||
        p.some((v: any) => typeof v !== "number" || !Number.isFinite(v)),
    )
  )
    throw new Error(`${n.path}: ongeldige mesh-punten`);
  const indices = mesh.faceVertexIndices;
  if (
    !Array.isArray(indices) ||
    !indices.length ||
    indices.some(
      (i: any) => !Number.isInteger(i) || i < 0 || i >= mesh.points.length,
    )
  )
    throw new Error(`${n.path}: ongeldige mesh-index`);
  // The shared schema has no counts: its indices are triangles. Packages may still state them.
  const counts = mesh.faceVertexCounts;
  if (
    indices.length % 3 !== 0 ||
    (counts !== undefined &&
      (!Array.isArray(counts) ||
        counts.some((c: any) => c !== 3) ||
        counts.length * 3 !== indices.length))
  )
    throw new Error(`${n.path}: alleen expliciete driehoeksmeshes ondersteund`);
  return { points: mesh.points, indices };
}
export function triangles(n: Node): { points: number[]; indices: number[] } {
  const { points, indices } = triangleMesh(n);
  return { points: points.flat(), indices };
}
export function label(n: Node): string {
  const name = n.attributes["bsi::ifc::prop::Name"];
  return n.attributes["openaec::label"] ?? n.attributes[studioAttributes.activity]?.name ??
    (typeof name === "string" && name ? name : n.path);
}
/** An element or storey without a name of its own goes by the name it has in the tree. */
export function treeLabel(p: Project, n: Node): string {
  const own = label(n);
  return own === n.path ? (projectIndex(p).treeNames.get(n.path) ?? own) : own;
}
export function physicalTarget(p: Project, path: string): string | undefined {
  if (isPhysical(p.nodes[path])) return path;
  return (projectIndex(p).outgoing.get(path) ?? []).find(
    (l) => l.source === path && l.relation !== "drawingCandidate" && isPhysical(p.nodes[l.target]),
  )?.target;
}
export function selectionFor(
  p: Project,
  path: string,
  current: string,
): string {
  const report = p.nodes[path]?.attributes["openaec::structuralSourceReport"];
  if (report && report.modelRefs.length === 0) return path;
  if (p.nodes[path]?.attributes["openaec::space"]) return path;
  if (p.nodes[path]?.attributes["openaec::spaceContext"])
    return p.nodes[path].attributes["openaec::spaceContext"].room;
  // Without a model or drawings the records themselves are what there is to select.
  const records = !physicalObjects(p).length && !projectIndex(p).byAttribute.has("openaec::drawing");
  if (
    !records &&
    !isPhysical(p.nodes[path]) &&
    (projectIndex(p).outgoing.get(path) ?? []).some((l) => l.target === current)
  )
    return current;
  return (
    physicalTarget(p, path) ??
    (projectIndex(p).outgoing.get(path) ?? []).find(
      (l) =>
        ["annotates", "depicts", "reports"].includes(l.relation) &&
        p.nodes[l.target]?.attributes["openaec::space"],
    )?.target ??
    (records ? path : current)
  );
}
export const isPhysical = (n: Node | undefined): boolean =>
  !!n?.attributes["openaec::member"] || isElement(n);
type Link = Project["links"][number];
export type Dependency = {
  before: string;
  type: string;
  timeLag?: string;
  timeLagRatio?: number;
  lagDurationType?: string;
};
const indexes = new WeakMap<
  Project,
  {
    physical: Node[];
    piles: Node[];
    /** Elements and storeys by the name of the child slot they are in. */
    treeNames: Map<string, string>;
    /** Per activity: its sequences, or the predecessor field that older packages carry. */
    predecessors: Map<string, Dependency[]>;
    byAttribute: Map<string, Node[]>;
    incoming: Map<string, Link[]>;
    outgoing: Map<string, Link[]>;
  }
>();
/**
 * Nodes that others inherit from and that no node holds as a child. As in IFC5 they are
 * no part of the model themselves: only what inherits from them is listed and counted.
 */
export function templates(p: Project): Set<string> {
  const active = (links: Node["children"]) =>
    Object.values(links ?? {}).filter((path): path is string => path !== null);
  const nodes = Object.values(p.nodes);
  const result = new Set(nodes.flatMap((n) => active(n.inherits)));
  if (result.size) for (const n of nodes) for (const child of active(n.children)) result.delete(child);
  return result;
}
export function projectIndex(p: Project) {
  let index = indexes.get(p);
  if (index) return index;
  index = {
    physical: [],
    piles: [],
    treeNames: new Map(),
    predecessors: new Map(),
    byAttribute: new Map(),
    incoming: new Map(),
    outgoing: new Map(),
  };
  const precede = (after: string, dependency: Dependency) =>
    index.predecessors.set(after, [...(index.predecessors.get(after) ?? []), dependency]);
  const template = templates(p);
  for (const n of Object.values(p.nodes)) {
    if (template.has(n.path)) continue;
    if (isPhysical(n)) index.physical.push(n);
    if (elementPile(n)) index.piles.push(n);
    for (const [name, path] of Object.entries(n.children ?? {})) {
      const child = path === null ? undefined : p.nodes[path];
      if (child && (isPhysical(child) || isStorey(child)) && !index.treeNames.has(child.path))
        index.treeNames.set(child.path, name);
    }
    const sequence = readAttribute(n, studioAttributes.sequence);
    if (sequence)
      precede(sequence.relatedProcess, {
        before: sequence.relatingProcess,
        type: sequence.sequenceType,
        timeLag: sequence.timeLag,
        timeLagRatio: sequence.timeLagRatio,
        lagDurationType: sequence.lagDurationType,
      });
    const before = readAttribute(n, studioAttributes.activity)?.predecessor;
    if (before) precede(n.path, { before, type: "FINISH_START" });
    for (const attribute of Object.keys(n.attributes)) {
      const key = canonicalAttributeKey(n, attribute);
      if (attribute !== key && Object.hasOwn(n.attributes, key)) continue;
      const list = index.byAttribute.get(key) ?? [];
      list.push(n);
      index.byAttribute.set(key, list);
    }
  }
  const indexLink = (l: Link) => {
    for (const [map, key] of [
      [index.incoming, l.target],
      [index.outgoing, l.source],
    ] as const) {
      const list = map.get(key) ?? [];
      list.push(l);
      map.set(key, list);
    }
  };
  for (const link of p.links) indexLink(link);
  // A cost item already points to its quantity. Reuse an unambiguous measured
  // element for navigation only. Never write a reverse link into the model.
  for (const key of [studioAttributes.estimateItem, studioAttributes.costItem]) {
    for (const row of index.byAttribute.get(key) ?? []) {
      if (index.outgoing.get(row.path)?.some((l) => l.relation === "costs")) continue;
      const quantity = readAttribute(row, key)?.quantity;
      if (typeof quantity !== "string" ||
          !p.nodes[quantity]?.attributes[studioAttributes.quantity]) continue;
      const targets = new Set((index.outgoing.get(quantity) ?? [])
        .filter((l) => l.relation === "quantifies" && isPhysical(p.nodes[l.target]))
        .map((l) => l.target));
      if (targets.size === 1)
        indexLink({ source: row.path, relation: "costs", target: [...targets][0] });
    }
  }
  indexes.set(p, index);
  return index;
}
export function filteredObjects(
  p: Project,
  filter: {
    storey?: string;
    category?: string;
    query?: string;
    foundation?: boolean;
  } = {},
): Node[] {
  const q = (filter.query ?? "").toLocaleLowerCase();
  return physicalObjects(p).filter((n) => {
    return (
      (!filter.storey || elementStorey(p, n) === filter.storey) &&
      (!filter.category || elementCategory(n) === filter.category) &&
      (!q ||
        `${treeLabel(p, n)} ${ifcClass(n) ?? ""}`
          .toLocaleLowerCase()
          .includes(q)) &&
      (filter.foundation !== false || !elementPile(n))
    );
  });
}
/** Assemblies use their descendant bounds; unknown bounds never invent a cut. */
export function selectionAboveCut(
  p: Project,
  path: string,
  height: number,
): boolean {
  const seen = new Set<string>();
  let min = Infinity;
  const visit = (id: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    const n = p.nodes[id];
    if (!n) return;
    const bounds = n.attributes["openaec::bounds"];
    if (bounds) min = Math.min(min, bounds[0][2]);
    for (const child of Object.values(n.children ?? {}))
      if (child) visit(child);
  };
  visit(path);
  return min !== Infinity && min > height;
}
