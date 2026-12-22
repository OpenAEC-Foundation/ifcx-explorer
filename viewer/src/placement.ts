import { isPhysical, physicalObjects, projectIndex, templates, triangleMesh, type Node, type Project } from "./project";
import { elementPile } from "./model-elements";
import { ifcClass, standsApart } from "./ifc-classes";

/** Rows of `usd::xformop`: a point is a row vector, so the last row is the translation. */
type Matrix = number[][];
/** A mesh of an element, and where it stands when that is not in project coordinates already. */
export type Body = { node: Node; matrix?: Matrix };

const visitLimit = 1_000_000;
const depthLimit = 256;

function placement(node: Node): Matrix | undefined {
  const matrix = node.attributes["usd::xformop"]?.transform;
  if (matrix === undefined) return;
  if (
    !Array.isArray(matrix) || matrix.length !== 4 ||
    !matrix.every((row) => Array.isArray(row) && row.length === 4 && row.every(Number.isFinite)) ||
    matrix.some((row, i) => row[3] !== (i === 3 ? 1 : 0))
  )
    throw new Error(`Ongeldige viewer-invoer: ${node.path}: usd::xformop`);
  return matrix.every((row, i) => row.every((v: number, j: number) => v === (i === j ? 1 : 0)))
    ? undefined
    : matrix;
}
const within = (local: Matrix | undefined, parent: Matrix | undefined): Matrix | undefined =>
  local && parent
    ? local.map((row) => [0, 1, 2, 3].map((k) => row.reduce((sum, v, i) => sum + v * parent[i][k], 0)))
    : (local ?? parent);
export const placed = ([x, y, z]: number[], m?: Matrix): number[] =>
  m
    ? [0, 1, 2].map((k) => x * m[0][k] + y * m[1][k] + z * m[2][k] + m[3][k])
    : [x, y, z];

const cache = new WeakMap<Project, Map<string, Body[]>>();
/**
 * The meshes of every element: on the node itself or below it, up to the next element.
 * A node that hangs in several places, as the parts of a type do, stands in each of them.
 */
export function elementBodies(p: Project): Map<string, Body[]> {
  const known = cache.get(p);
  if (known) return known;
  const result = new Map<string, Body[]>();
  const children = (n: Node) =>
    Object.values(n.children ?? {}).filter((path): path is string => !!path && !!p.nodes[path]);
  const matrices = new Map<string, number>();
  const seen = new Set<string>();
  const reached = new Set<string>();
  const walk = (root: string) => {
    const stack: { path: string; parent?: Matrix; owner?: string; depth: number }[] = [{ path: root, depth: 0 }];
    for (let at = stack.pop(); at; at = stack.pop()) {
      const node = p.nodes[at.path];
      const matrix = within(placement(node), at.parent);
      const owner = isPhysical(node) || elementPile(node)
        ? node.path
        : standsApart(ifcClass(node)) ? undefined : at.owner;
      const position = matrix ? JSON.stringify(matrix) : "";
      if (!matrices.has(position)) matrices.set(position, matrices.size);
      const key = `${matrices.get(position)} ${owner ?? ""}\0${node.path}`;
      if (seen.has(key)) continue;
      seen.add(key);
      reached.add(node.path);
      if (at.depth > depthLimit || seen.size > visitLimit)
        throw new Error(`Ongeldige viewer-invoer: ${node.path}: te veel geneste of herhaalde plaatsingen`);
      // Drawings and recorded bounds are read in project coordinates only.
      if (matrix)
        for (const attribute of Object.keys(node.attributes))
          if (attribute.startsWith("ifccad::") || attribute === "openaec::bounds")
            throw new Error(`${node.path}: plaatsing usd::xformop van ${attribute} wordt nog niet ondersteund.`);
      if (owner && node.attributes["usd::usdgeom::mesh"]) {
        const bodies = result.get(owner) ?? [];
        bodies.push({ node, ...(matrix && { matrix }) });
        result.set(owner, bodies);
      }
      for (const path of children(node)) stack.push({ path, parent: matrix, owner, depth: at.depth + 1 });
    }
  };
  const all = Object.values(p.nodes);
  if (all.some((n) => placement(n))) {
    const held = new Set(all.flatMap(children)), template = templates(p);
    for (const { path } of all) if (!held.has(path) && !template.has(path)) walk(path);
  }
  // Where nothing above an element moves it, its own part of the tree is enough.
  for (const { path } of [...physicalObjects(p), ...projectIndex(p).piles]) if (!reached.has(path)) walk(path);
  cache.set(p, result);
  return result;
}
/** All meshes of an element as one, in project coordinates. */
export function elementShape(p: Project, path: string): { points: number[][]; indices: number[] } | undefined {
  const bodies = elementBodies(p).get(path);
  if (!bodies) return;
  if (bodies.length === 1 && !bodies[0].matrix) return triangleMesh(bodies[0].node);
  const points: number[][] = [], indices: number[] = [];
  for (const { node, matrix } of bodies) {
    const mesh = triangleMesh(node), first = points.length;
    for (const point of mesh.points) points.push(placed(point, matrix));
    for (const index of mesh.indices) indices.push(first + index);
  }
  return { points, indices };
}
