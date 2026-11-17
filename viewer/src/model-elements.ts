import type { Node, Project } from "./project";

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

export function isReferenceElement(node: Node | undefined): boolean {
  return typeof elementRole(node) === "string";
}

export function elementCategory(node: Node | undefined): string | undefined {
  return node?.attributes[referenceCategory] ?? legacyElement(node)?.category;
}

const storeysByProject = new WeakMap<Project, Map<string, string | null>>();

export function elementStorey(project: Project, node: Node): string | null | undefined {
  if (!Object.hasOwn(node.attributes, referenceElementRole))
    return legacyElement(node)?.storey;
  let storeys = storeysByProject.get(project);
  if (!storeys) {
    storeys = new Map();
    for (const level of Object.values(project.nodes)) {
      if (level.attributes["openaec::spatial"]?.kind !== "storey") continue;
      for (const target of Object.values(level.children ?? {})) {
        if (target === null) continue;
        const previous = storeys.get(target);
        storeys.set(target, previous === undefined || previous === level.path ? level.path : null);
      }
    }
    storeysByProject.set(project, storeys);
  }
  return storeys.get(node.path);
}

export function elementDetails(project: Project, node: Node) {
  if (!isReferenceElement(node)) return;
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
