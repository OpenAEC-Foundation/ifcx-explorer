import { readAttribute, studioAttributes } from "../studio-attributes";
import { existingPiles } from "./pile-context";
import { elementPile } from "../model-elements";
import { costLinkTarget, relatedObjects, singlePilePlan, type Project } from "../project";
import type { Studio } from "./adapters";
export type StudioSelection = {
  ids: string[];
  column?: "quantity" | "description";
};
export type StudioDestination = { app: Studio; selection: StudioSelection };
export function studioSelection(
  p: Project,
  element: string,
  relation: string,
): StudioDestination | undefined {
  if (relation === "quantifies" || relation === "costs") {
    const target = costLinkTarget(p, element, relation);
    if (target?.row)
      return {
        app: "calc",
        selection: {
          ids: [target.row],
          column: relation === "quantifies" ? "quantity" : "description",
        },
      };
  } else if (relation === "schedules") {
    const ids = relatedObjects(p, element, relation).map((n) => n.path);
    if (ids.length) return { app: "planner", selection: { ids } };
  } else if (relation === "pile") {
    const loads = readAttribute(
      singlePilePlan(p),
      studioAttributes.pilePlanInput,
    )?.loads;
    const load = loads?.find((n: any) => n.element === element);
    if (load) return { app: "pile", selection: { ids: [String(load.number)] } };
    if (
      elementPile(p.nodes[element])?.status === "existing" &&
      existingPiles(p).some((e) => e.id === element)
    )
      return { app: "pile", selection: { ids: [element] } };
  }
}
