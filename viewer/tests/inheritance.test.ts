import test from "node:test";
import assert from "node:assert/strict";
import { costItems, costTotal, filteredObjects, physicalObjects, projectIndex, validateProjection, type Node, type Project } from "../src/project.ts";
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
test("a placement without geometry opens; one that would move a shape is still refused", () => {
  // The way Open Stair Studio writes it: the shapes are elsewhere, in project coordinates.
  const stair: Node[] = [
    { path: "/project", attributes: {}, children: { definition: "/definition", instance: "/instance", tread: "/tread" } },
    { path: "/definition", attributes: { "openaec::stair::definition": { family: "steel" } } },
    { path: "/instance", inherits: { definition: "/definition" },
      attributes: { "openaec::stair::definition": { family: "steel" }, "usd::xformop": placement } },
    { path: "/tread", attributes: { "usd::usdgeom::mesh": mesh, "openaec::reference::elementRole": "part" } },
  ];
  validateProjection(project(stair));
  assert.equal(physicalObjects(project(stair)).length, 1);
  // An instance that gets its body from its type, and a loop of children on the way.
  const placed: Node[] = [
    { path: "/type", attributes: {}, children: { body: "/body" } },
    { path: "/instance", attributes: { "usd::xformop": placement }, children: { body: "/body" }, inherits: { type: "/type" } },
    { path: "/body", attributes: {}, children: { up: "/instance", part: "/part" } },
    { path: "/part", attributes: { "usd::usdgeom::mesh": mesh } },
  ];
  assert.throws(() => validateProjection(project(placed)), /\/instance: plaatsing usd::xformop/);
});
