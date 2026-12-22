import test from "node:test";
import assert from "node:assert/strict";
import { costItems, costTotal, filteredObjects, physicalObjects, projectIndex, validateProjection, type Node, type Project } from "../src/project.ts";
import { elementShape } from "../src/placement.ts";
import { existingPiles } from "../src/studios/pile-context.ts";

const mesh = { points: [[0, 0, 0], [1, 0, 0], [0, 1, 0]], faceVertexCounts: [3], faceVertexIndices: [0, 1, 2] };
const placement = { transform: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [9, 0, 0, 1]] };
// As the loader hands it over: what a node inherits is already among its attributes.
const project = (nodes: Node[]): Project => ({
  manifest: { projectId: "urn:test" }, documents: [], links: [], warnings: [],
  nodes: Object.fromEntries(nodes.map((n) => [n.path, n])),
});
const pile = {
  "bsi::ifc::class": { code: "IfcPile", uri: "" },
  "openaec::reference::elementRole": "part",
  "openaec::reference::phase": "existing",
  "openaec::cost::estimateItem": { total: 10 },
  "usd::usdgeom::mesh": mesh,
};
const occurrences = ["/a", "/b"].map((path) => ({ path, attributes: { ...pile }, inherits: { type: "/type" } }));

test("a template is not counted next to the elements that inherit from it", () => {
  const p = project([{ path: "/type", attributes: pile }, ...occurrences]);
  assert.deepEqual(physicalObjects(p).map((n) => n.path), ["/a", "/b"]);
  assert.equal(filteredObjects(p).length, 2);
  assert.equal(projectIndex(p).piles.length, 2);
  assert.equal(existingPiles(p).length, 2);
  assert.equal(costItems(p).length, 2);
  assert.equal(costTotal(p), 20);
});
test("an element that lends its data to another one stays an element", () => {
  const p = project([
    { path: "/storey", attributes: {}, children: { pile: "/type", gone: null } },
    { path: "/type", attributes: pile, inherits: { off: null } },
    ...occurrences,
  ]);
  assert.equal(physicalObjects(p).length, 3);
  assert.equal(costTotal(p), 30);
});
test("a placement next to shapes that are in project coordinates moves nothing", () => {
  // The way Open Stair Studio writes it.
  const p = project([
    { path: "/project", attributes: {}, children: { definition: "/definition", instance: "/instance", tread: "/tread" } },
    { path: "/definition", attributes: { "openaec::stair::definition": { family: "steel" } } },
    { path: "/instance", inherits: { definition: "/definition" },
      attributes: { "openaec::stair::definition": { family: "steel" }, "usd::xformop": placement } },
    { path: "/tread", attributes: { "usd::usdgeom::mesh": mesh, "openaec::reference::elementRole": "part" } },
  ]);
  validateProjection(p);
  assert.equal(physicalObjects(p).length, 1);
  assert.deepEqual(elementShape(p, "/tread")!.points, mesh.points);
});

// The way Open BIM Studio writes it: a type holds its parts once, an instance puts them somewhere.
const element = { "openaec::reference::elementRole": "part" };
const quarterTurn = { transform: [[0, 1, 0, 0], [-1, 0, 0, 0], [0, 0, 1, 0], [5, 0, 3, 1]] };
const component = (): Node[] => [
  { path: "/storey", attributes: { "usd::xformop": { transform: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 100, 1]] } },
    children: { a: "/a", b: "/b" } },
  { path: "/type", attributes: element, children: { part: "/part" } },
  { path: "/a", attributes: { ...element, "usd::xformop": placement }, children: { part: "/part" }, inherits: { type: "/type" } },
  { path: "/b", attributes: { ...element, "usd::xformop": quarterTurn }, children: { part: "/part" }, inherits: { type: "/type" } },
  { path: "/part", attributes: { "usd::xformop": { transform: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 2, 0, 1]] } }, children: { body: "/body", other: "/body2" } },
  { path: "/body", attributes: { "usd::usdgeom::mesh": mesh } },
  { path: "/body2", attributes: { "usd::usdgeom::mesh": mesh, "usd::xformop": placement } },
];
test("each instance has the shapes of its type, moved by every placement above them", () => {
  const p = project(component());
  validateProjection(p);
  assert.deepEqual(physicalObjects(p).map((n) => n.path), ["/a", "/b"]);
  const shape = (path: string) => {
    const { points, indices } = elementShape(p, path)!;
    return { corners: [0, 3].map((i) => points[indices[i]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]), indices: indices.length };
  };
  assert.deepEqual(shape("/a"), { corners: [[9, 2, 100], [18, 2, 100]], indices: 6 });
  // First 2 along Y (and 9 along X for the second body), then the turn, then the move.
  assert.deepEqual(shape("/b"), { corners: [[3, 0, 103], [3, 9, 103]], indices: 6 });
  assert.equal(elementShape(p, "/part"), undefined);
});
test("an element with two parents stands there once, and keeps its own shapes", () => {
  const p = project([
    { path: "/storey", attributes: {}, children: { wall: "/wall", assembly: "/assembly" } },
    { path: "/assembly", attributes: element, children: { wall: "/wall" } },
    { path: "/wall", attributes: { ...element, "usd::usdgeom::mesh": mesh }, children: { up: "/storey" } },
  ]);
  validateProjection(p);
  assert.equal(elementShape(p, "/wall")!.indices.length, 3);
  assert.equal(elementShape(p, "/assembly"), undefined);
});
test("a placed existing pile gives Pile Plan Studio its place in the project", () => {
  const nodes = component();
  for (const n of nodes) if (n.path === "/a") Object.assign(n.attributes, {
    "bsi::ifc::class": { code: "IfcPile", uri: "" }, "openaec::reference::phase": "existing",
  });
  const [found] = existingPiles(project(nodes));
  assert.deepEqual([found.x_mm, found.y_mm], [14000, 2500]);
});
test("a placement that cannot be shown right is refused with the node", () => {
  const refused = (change: (nodes: Record<string, Node>) => void, message: RegExp) => {
    const p = project(component());
    change(p.nodes);
    assert.throws(() => validateProjection(p), message);
  };
  refused((n) => (n["/body"].attributes["ifccad::geom::curve"] = {}), /\/body: plaatsing usd::xformop van ifccad::geom::curve/);
  refused((n) => (n["/a"].attributes["openaec::bounds"] = [[0, 0, 0], [1, 1, 1]]), /\/a: plaatsing usd::xformop van openaec::bounds/);
  for (const transform of [null, [[1, 0, 0, 0]], [[1, 0, 0, 1], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]], [[1, 0, 0, 0], [0, "1", 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]]])
    refused((n) => (n["/a"].attributes["usd::xformop"] = { transform }), /\/a: usd::xformop/);
  // A loop that moves on every round never ends.
  refused((n) => (n["/body"].children = { again: "/part" }), /te veel geneste of herhaalde plaatsingen/);
});
