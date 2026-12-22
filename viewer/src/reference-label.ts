import { readAttribute, studioAttributes } from "./studio-attributes";
import { label, type Project, type Node } from "./project";
import { isReferenceElement } from "./model-elements";
import {
  getLanguage,
  referenceTitle,
  referenceRoomTitle,
  referenceActivityTitle,
} from "./i18n";
const indexes = new WeakMap<Project, Map<string, number>>();
/** A presentation alias from reviewed report correspondence, never a source edit. */
export function referenceLabel(
  project: Project | undefined,
  node: Node,
): string {
  if (readAttribute(node, studioAttributes.activity))
    return referenceActivityTitle(label(node));
  if (readAttribute(node, studioAttributes.cptProfile) && getLanguage() === "en")
    return label(node).replace(/^Sondering (\d+)$/, "CPT $1");
  if (node.attributes["openaec::space"]) return referenceRoomTitle(label(node));
  if (!project || !isReferenceElement(node))
    return referenceTitle(label(node));
  let index = indexes.get(project);
  if (!index) {
    index = new Map();
    for (const n of Object.values(project.nodes)) {
      const r = n.attributes["openaec::structuralSourceReport"];
      if (
        r?.kind !== "foundation-group" ||
        project.warnings.some(
          (w) => w.code === "STALE_DERIVATION" && w.node === n.path,
        )
      )
        continue;
      for (const id of r.modelRefs) index.set(id, r.payload.group.beamNumber);
    }
    indexes.set(project, index);
  }
  const number = index.get(node.path);
  return number
    ? (getLanguage() === "en" ? "Foundation beam " : "Funderingsbalk ") + number
    : label(node);
}
