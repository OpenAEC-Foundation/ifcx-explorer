import { dict, string, type Item, type Model } from "./document";

export const meshKey = "usd::usdgeom::mesh";
const fire = "bsi::ifc::prop::FireRating";
const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const vector = (v: unknown, n: number): v is number[] =>
  Array.isArray(v) && v.length === n && v.every(Number.isFinite);

// USD uses row vectors. Applying the local transform before the parent
// gives the column-major array that WebGL expects, without transposing it.
function placement(parent: number[], op: unknown) {
  if (op === undefined) return parent;
  const rows = dict(op).transform;
  if (
    !Array.isArray(rows) ||
    rows.length !== 4 ||
    !rows.every((r) => vector(r, 4)) ||
    rows.some((r, i) => r[3] !== Number(i === 3))
  )
    return;
  const world = rows.flatMap((row) =>
    [0, 1, 2, 3].map((col) =>
      row.reduce(
        (sum: number, v: number, i: number) => sum + v * parent[i * 4 + col],
        0,
      ),
    ),
  );
  if (world.every(Number.isFinite)) return world;
}

function triangles(value: unknown) {
  const {
    points,
    faceVertexIndices: indices,
    faceVertexCounts: counts,
  } = dict(value);
  if (
    !Array.isArray(points) ||
    !points.every((p) => vector(p, 3)) ||
    !Array.isArray(indices) ||
    !indices.length ||
    indices.length % 3 ||
    !indices.every(
      (i) => Number.isSafeInteger(i) && i >= 0 && i < points.length,
    ) ||
    (counts !== undefined &&
      (!Array.isArray(counts) ||
        counts.length * 3 !== indices.length ||
        !counts.every((n) => n === 3)))
  )
    return;
  return {
    positions: points.flat() as number[],
    indices: indices.slice() as number[],
  };
}

type Style = { color: number[]; opacity: number };
type Instance = Style & {
  path: string;
  mesh: string;
  matrix: number[];
  space: boolean;
  title: string;
  rating: string;
  inherited: boolean;
  storey?: string;
  srgb: boolean;
};
export function geometry(model: Model) {
  const targets = new Set<string>();
  for (const node of model.nodes.values()) {
    for (const edge of node.outgoing)
      if (edge.kind !== "Reference") targets.add(edge.to);
  }
  const shapes = new Map<string, NonNullable<ReturnType<typeof triangles>>>();
  const instances: Instance[] = [];
  const storeys = new Map<string, string>();
  const levels = new Map<string, string>();
  for (const node of model.nodes.values()) {
    if (node.kind !== "IfcBuildingStorey") continue;
    levels.set(node.path, node.title);
    for (const edge of node.outgoing)
      if (edge.kind === "children") storeys.set(edge.to, node.path);
  }
  const placements = new Set<string>();
  const active = new Set<string>();
  let skipped = 0,
    visits = 0,
    faces = 0;
  function visit(path: string, parent: number[], style: Style, owner?: Item) {
    if (++visits > 100000 || instances.length >= 10000) throw Error("limit");
    const node = model.nodes.get(path);
    if (!node || active.has(path) || active.size >= 128) {
      skipped++;
      return;
    }
    const { attrs, raw } = node;
    if (
      dict(attrs["usd::usdgeom::visibility"]).visibility === "invisible" ||
      "bsi::ifc::spaceBoundary" in attrs
    )
      return;
    const matrix = placement(parent, attrs["usd::xformop"]);
    if (!matrix) {
      skipped++;
      return;
    }
    if (string(dict(attrs["bsi::ifc::class"]).code)) owner = node;
    const color =
        attrs["bsi::ifc::presentation::diffuseColor"] ??
        dict(attrs["openaec::appearance"]).color,
      opacity =
        attrs["bsi::ifc::presentation::opacity"] ??
        dict(attrs["openaec::appearance"]).opacity;
    const material = {
      color:
        vector(color, 3) && color.every((v) => v >= 0 && v <= 1)
          ? color.slice()
          : style.color,
      opacity:
        typeof opacity === "number" && opacity >= 0 && opacity <= 1
          ? opacity
          : style.opacity,
    };
    const placementKey =
      meshKey in attrs ? JSON.stringify([owner?.path, path, matrix]) : "";
    if (placementKey && material.opacity > 0 && !placements.has(placementKey)) {
      placements.add(placementKey);
      const shape = shapes.get(path) ?? triangles(attrs[meshKey]);
      if (!shape) skipped++;
      else {
        faces += shape.indices.length / 3;
        if (faces > 2000000) throw Error("limit");
        shapes.set(path, shape);
        const item = owner ?? node;
        instances.push({
          ...material,
          matrix: matrix.slice(),
          path: item.path,
          title: item.title,
          storey: storeys.get(item.path),
          srgb:
            !!attrs["openaec::appearance"] &&
            !attrs["bsi::ifc::presentation::diffuseColor"],
          mesh: path,
          space: item.kind === "IfcSpace",
          rating: string(item.attrs[fire]),
          inherited: !!item.rows.find((r) => r.key === fire)?.origins?.at(-1)
            ?.via,
        });
      }
    }
    active.add(path);
    const children = dict(raw.children);
    for (const [slot, child] of Object.entries(children)) {
      if (slot === "Basis" && typeof children.Body === "string") continue;
      if (typeof child === "string") visit(child, matrix, material, owner);
    }
    active.delete(path);
  }
  for (const path of model.nodes.keys())
    if (!targets.has(path))
      visit(path, identity, { color: [0.58, 0.64, 0.7], opacity: 1 });
  return {
    shapes: Object.fromEntries(shapes),
    instances,
    skipped,
    levels: Object.fromEntries(levels),
  };
}
export type Geometry = ReturnType<typeof geometry>;
