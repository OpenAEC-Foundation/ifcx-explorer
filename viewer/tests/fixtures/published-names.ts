import type { Project } from "../../src/project.ts";

/** Write a current project the way v2026.52.0 packages were published. */
export function asPublished(project: Project): Project {
  const nodes: Project["nodes"] = {};
  const dropped = new Set<string>();
  const predecessors = new Map<string, string>();
  for (const node of Object.values(project.nodes)) {
    const sequence = node.attributes["openaec::planning::sequence"];
    if (sequence) predecessors.set(sequence.relatedProcess, sequence.relatingProcess);
  }
  for (const [path, node] of Object.entries(project.nodes)) {
    const {
      "openaec::planning::activity": activity,
      "openaec::planning::sequence": sequence,
      "openaec::foundation::pile": pile,
      "openaec::foundation::pilePlan": _variant,
      "openaec::foundation::loadPoint": load,
      "openaec::cpt": cpt,
      "openaec::explorer::pilePlanInput": plan,
      "openaec::explorer::cptProfile": profile,
      ...attributes
    } = node.attributes;
    if (sequence || load || cpt) {
      dropped.add(path);
      continue;
    }
    if (activity)
      attributes["openaec::planning::activity"] = {
        start: activity.start,
        endExclusive: activity.endExclusive,
        status: "example",
        ...(predecessors.has(path) ? { predecessor: predecessors.get(path) } : {}),
      };
    if (plan) attributes["openaec::foundation::pilePlan"] = plan;
    if (profile)
      attributes["openaec::sounding"] = {
        id: path, name: attributes["openaec::label"], xy: null, xyCode: null, ...profile,
      };
    if (attributes["bsi::ifc::class"]?.code === "IfcPile") {
      const { "bsi::ifc::prop::Length": length } = attributes;
      delete attributes["bsi::ifc::prop::Length"];
      attributes["openaec::pile"] = pile
        ? { status: "planned", tipNapM: pile.tipLevel, scheduledLengthM: length, diameterMm: pile.pileSize }
        : { status: "existing" };
    }
    nodes[path] = { ...node, attributes };
  }
  return { ...project, nodes, links: project.links.filter((l) => !dropped.has(l.source)) };
}
