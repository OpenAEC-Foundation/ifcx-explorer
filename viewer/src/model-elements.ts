import type { Node, Project } from "./project";
import { studioAttributes } from "./studio-attributes";
import { ifcClass, isElementClass } from "./ifc-classes";

type LegacyElement = {
  sourceClass: string;
  representation: string;
  category: string;
  role: string;
  phase: string;
  storey: string;
  type?: string;
  materialSet?: string;
  materials: string[];
};

export const referenceElementRole = "openaec::reference::elementRole";
export const referenceCategory = "openaec::reference::category";
export const referencePhase = "openaec::reference::phase";
export const elementType = "openaec::elementType";
export const materialLayerSet = "openaec::materialLayerSet";
export const assignedMaterials = "openaec::assignedMaterials";

// Suite can carry its own authoring data under the same attribute name.
export function legacyElement(node: Node | undefined): LegacyElement | undefined {
  const value = node?.attributes["openaec::element"];
  if (
    value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.hasOwn(value, "storey") &&
    (Object.hasOwn(value, "sourceClass") || Object.hasOwn(value, "representation"))
  )
    return value;
}

export function elementRole(node: Node | undefined): string | undefined {
  return node?.attributes[referenceElementRole] ?? legacyElement(node)?.role;
}

export type Pile = { status: string; tipNapM?: number; lengthM?: number; diameterMm?: number };
/** One reading of every published spelling. An existing pile has no design data, only its class and phase. */
export function elementPile(node: Node | undefined): Pile | undefined {
  if (!node) return undefined;
  const a = node.attributes;
  const published = a["openaec::pile"];
  if (published)
    return { status: published.status, tipNapM: published.tipNapM, lengthM: published.scheduledLengthM, diameterMm: published.diameterMm };
  const phase = a[referencePhase];
  const pile = a[studioAttributes.pile];
  if (pile)
    return { status: phase ?? "planned", tipNapM: pile.tipLevel, lengthM: a["bsi::ifc::prop::Length"], diameterMm: pile.pileSize };
  if (ifcClass(node) === "IfcPile" && (phase === "planned" || phase === "existing"))
    return { status: phase };
}

/** By its reference role, which our own packages carry, and otherwise by what IFC calls it. */
export function isElement(node: Node | undefined): boolean {
  return typeof elementRole(node) === "string" || isElementClass(ifcClass(node));
}

export function elementCategory(node: Node | undefined): string | undefined {
  return node?.attributes[referenceCategory] ?? legacyElement(node)?.category;
}

const storeysByProject = new WeakMap<Project, Map<string, string | null>>();

export const isStorey = (node: Node): boolean =>
  node.attributes["openaec::spatial"]?.kind === "storey" || ifcClass(node) === "IfcBuildingStorey";
export const storeyElevation = (node: Node): number =>
  [node.attributes["openaec::spatial"]?.elevationM, node.attributes["bsi::ifc::prop::RefElevation"]]
    .find(Number.isFinite) ?? 0;

/** The nearest storey above the element in the tree; `null` when two are equally near. */
export function elementStorey(project: Project, node: Node): string | null | undefined {
  const legacy = Object.hasOwn(node.attributes, referenceElementRole) ? undefined : legacyElement(node);
  if (legacy) return legacy.storey;
  let storeys = storeysByProject.get(project);
  if (!storeys) {
    storeys = new Map();
    let level = new Map<string, string | null>(
      Object.values(project.nodes).filter(isStorey).map((n) => [n.path, n.path]),
    );
    while (level.size) {
      const below = new Map<string, string | null>();
      for (const [path, storey] of level)
        for (const child of Object.values(project.nodes[path].children ?? {})) {
          if (!child || storeys.has(child) || !project.nodes[child] || isStorey(project.nodes[child])) continue;
          below.set(child, below.has(child) && below.get(child) !== storey ? null : storey);
        }
      for (const [path, storey] of below) storeys.set(path, storey);
      level = below;
    }
    storeysByProject.set(project, storeys);
  }
  return storeys.get(node.path);
}

export function elementDetails(project: Project, node: Node) {
  if (!isElement(node)) return;
  const attrs = node.attributes;
  const legacy = Object.hasOwn(attrs, referenceElementRole) ? undefined : legacyElement(node);
  const source = attrs["openaec::provenance"];
  const layerSet = attrs[materialLayerSet];
  const layers = typeof layerSet === "string"
    ? project.nodes[layerSet]?.attributes["openaec::materialLayers"]?.layers
    : undefined;
  return {
    sourceClass: source?.sourceClass ?? legacy?.sourceClass,
    category: elementCategory(node),
    role: elementRole(node),
    phase: attrs[referencePhase] ?? legacy?.phase,
    storey: elementStorey(project, node),
    type: attrs[elementType] ?? legacy?.type,
    materials:
      attrs[assignedMaterials] ??
      legacy?.materials ??
      layers?.map((layer: { material: string }) => layer.material) ??
      [],
  };
}
