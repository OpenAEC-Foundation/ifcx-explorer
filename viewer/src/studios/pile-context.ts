import { projectIndex, type Project } from "../project";
import { elementPile } from "../model-elements";
import { elementBodies, placed } from "../placement";
export type ExistingPileContext = {
  id: string;
  name: string;
  source_label: string;
  status: "existing";
  x_mm: number;
  y_mm: number;
  design_load_kn: null;
  bearing_capacity_kn: null;
  position_source: "ifc-mesh-bounds-centre";
};
const cache = new WeakMap<Project, ExistingPileContext[]>();
/** Context positions from already-curated source geometry; never an engineering load point. */
export function existingPiles(project: Project): ExistingPileContext[] {
  const cached = cache.get(project);
  if (cached) return cached;
  const result: ExistingPileContext[] = [...projectIndex(project).piles]
    .filter(
      (n) =>
        n.attributes["bsi::ifc::class"]?.code === "IfcPile" &&
        elementPile(n)?.status === "existing",
    )
    .sort((a, b) => a.path.localeCompare(b.path))
    .map((n, index) => {
      const bodies = (elementBodies(project).get(n.path) ?? []).map(({ node, matrix }) => ({
        points: node.attributes["usd::usdgeom::mesh"].points,
        matrix,
      }));
      if (
        !bodies.length ||
        bodies.some(
          ({ points }) =>
            !Array.isArray(points) ||
            !points.length ||
            points.some(
              (p: any) =>
                !Array.isArray(p) ||
                p.length < 3 ||
                !p.every((v: any) => typeof v === "number" && Number.isFinite(v)),
            ),
        )
      )
        throw Error("Bestaande paal heeft geen geldige bronpositie: " + n.path);
      const points = bodies.flatMap(({ points, matrix }) => points.map((p: number[]) => placed(p, matrix)));
      const centre = (axis: number) =>
        (Math.min(...points.map((p) => p[axis])) +
          Math.max(...points.map((p) => p[axis]))) *
        500;
      return {
        id: n.path,
        name: "B-" + String(index + 1).padStart(2, "0"),
        source_label: String(n.attributes["openaec::label"] ?? n.path),
        status: "existing",
        x_mm: centre(0),
        y_mm: centre(1),
        design_load_kn: null,
        bearing_capacity_kn: null,
        position_source: "ifc-mesh-bounds-centre",
      };
    });
  cache.set(project, result);
  return result;
}
