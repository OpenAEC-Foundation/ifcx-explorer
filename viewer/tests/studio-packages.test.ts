import assert from "node:assert/strict";
import { test } from "node:test";
import {
  filteredObjects, label, packageContents, physicalObjects, projectName, projectPresentation, selectionFor,
  triangleMesh, treeLabel, validateProjection, type Project,
} from "../src/project.ts";
import { elementStorey, isElement } from "../src/model-elements.ts";
import { elementBodies } from "../src/placement.ts";
import { studioFile } from "../src/studios/adapters.ts";

// The way the studios write a package: IFC classes and shared names, no reference role.
const mesh = { points: [[0, 0, 0], [1, 0, 0], [0, 1, 0]], faceVertexIndices: [0, 1, 2] };
const ifc = (code: string, more = {}) => ({ "bsi::ifc::class": { code }, ...more });
const name = (value: string) => ({ "bsi::ifc::prop::Name": value });
function project(nodes: Record<string, { attributes?: object; children?: Record<string, string | null> }>, links: Project["links"] = []): Project {
  return {
    manifest: { projectId: "urn:test" }, documents: ["urn:test"], warnings: [], links,
    nodes: Object.fromEntries(Object.entries(nodes).map(([path, n]) => [path, { path, attributes: {}, ...n }])),
  };
}
const house = () => project({
  site: { attributes: ifc("IfcProject", name("House")), children: { Building: "building" } },
  building: { attributes: ifc("IfcBuilding"), children: { Ground: "ground", First: "first" } },
  ground: { attributes: ifc("IfcBuildingStorey", { ...name("Ground floor"), "bsi::ifc::prop::RefElevation": 0 }), children: { Wall_5: "wall", Room: "room", Group: "group" } },
  first: { attributes: ifc("IfcBuildingStorey"), children: { Slab_21: "slab", Shared: "shared" } },
  group: { attributes: ifc("IfcGroup"), children: { Shared: "shared", Stair: "stair" } },
  wall: { attributes: ifc("IfcWall", name("Wall A")), children: { Body: "body", Void: "void", Door: "door" } },
  body: { attributes: { "usd::usdgeom::mesh": mesh } },
  void: { attributes: ifc("IfcOpeningElement"), children: { Body: "hole" } },
  hole: { attributes: { "usd::usdgeom::mesh": mesh } },
  door: { attributes: ifc("IfcDoor", { "openaec::label": "Front door", ...name("D1") }) },
  room: { attributes: ifc("IfcSpace", { "usd::usdgeom::mesh": mesh }) },
  slab: { attributes: ifc("IfcSlab") },
  shared: { attributes: ifc("IfcColumn") },
  stair: { attributes: { ...ifc("IfcGroup"), "openaec::reference::elementRole": "assembly" } },
  type: { attributes: ifc("IfcWallType", name("Cavity wall")) },
  wrong: { attributes: { "bsi::ifc::class": null } },
});

test("an element is known by its role, and otherwise by its IFC class", () => {
  const p = house();
  validateProjection(p);
  assert.deepEqual(physicalObjects(p).map((n) => n.path), ["wall", "door", "slab", "shared", "stair"]);
  for (const code of ["IfcProject", "IfcSite", "IfcBuildingStorey", "IfcSpace", "IfcOpeningElement", "IfcVirtualElement",
    "IfcDoorType", "IfcGrid", "IfcAnnotation", "IfcCostItem", "constructor", undefined])
    assert.equal(isElement({ path: "x", attributes: { "bsi::ifc::class": { code } } }), false, code);
});

test("name and storey come from the shared attributes, and from the tree where those are silent", () => {
  const p = house();
  assert.deepEqual(physicalObjects(p).map((n) => treeLabel(p, n)), ["Wall A", "Front door", "Slab_21", "Shared", "Stair"]);
  assert.equal(treeLabel(p, p.nodes.first), "First");
  assert.equal(label(p.nodes.slab), "slab");
  // `shared` is directly on the first floor, and deeper on the ground floor.
  assert.deepEqual(physicalObjects(p).map((n) => elementStorey(p, n)), ["ground", "ground", "first", "first", "ground"]);
  assert.deepEqual(filteredObjects(p, { storey: "ground", query: "door" }).map((n) => n.path), ["door"]);

  const twice = house();
  twice.nodes.ground.children!.Slab = "slab";
  twice.nodes.slab.children = { Part: "part" };
  twice.nodes.part = { path: "part", attributes: ifc("IfcBuildingElementPart") };
  validateProjection(twice);
  assert.equal(elementStorey(twice, twice.nodes.slab), null);
  assert.equal(elementStorey(twice, twice.nodes.part), null);
});

test("the shape of an opening or a space is no part of the element around it", () => {
  const p = house();
  assert.deepEqual([...elementBodies(p)].map(([path, bodies]) => [path, bodies.map((b) => b.node.path)]), [["wall", ["body"]]]);
});

test("the indices of a mesh are triangles, with or without a count per face", () => {
  const shape = (more: object) => triangleMesh({ path: "x", attributes: { "usd::usdgeom::mesh": { ...mesh, ...more } } });
  assert.deepEqual(shape({}).indices, [0, 1, 2]);
  assert.deepEqual(shape({ faceVertexCounts: [3] }).indices, [0, 1, 2]);
  for (const wrong of [{ faceVertexIndices: [0, 1] }, { faceVertexCounts: [4] }, { faceVertexCounts: null }, { faceVertexCounts: [3, 3] }])
    assert.throws(() => shape(wrong), /driehoeksmeshes/);
});

const planning = {
  plan: { attributes: { "openaec::planning::workplan": { name: "Extension" } } },
  pour: { attributes: { "openaec::planning::activity": { name: "Pour", predefinedType: "CONSTRUCTION", start: "2027-01-04", endExclusive: "2027-01-05" } } },
  cure: { attributes: { "openaec::planning::activity": { name: "Cure", predefinedType: "CONSTRUCTION", start: "2027-01-05", endExclusive: "2027-01-08" } } },
};
const estimate = {
  row: { attributes: { ...ifc("IfcCostItem"), "openaec::label": "Excavate", "openaec::quantity": { value: 4, unit: "m³", formula: "", status: "entered" },
    "openaec::cost::estimateItem": { quantity: "row", unit: "m³", rate: 25, total: 100, currency: "EUR", status: "entered", assumption: "" } } },
};
const pile = { pile: { attributes: ifc("IfcPile", { "openaec::foundation::pile": { loadPoint: "point", pileNumber: "1", pileSize: 290, tipLevel: -18 } }) }, point: {} };

test("a package opens on the first tab that has something of it", () => {
  const tab = (nodes: Parameters<typeof project>[0]) => {
    const p = project(nodes);
    validateProjection(p);
    const { tab, shaped, initialSelection } = projectPresentation(p, "nl-NL")!;
    return [tab, shaped, initialSelection];
  };
  assert.deepEqual(tab(planning), ["planning", false, ""]);
  assert.deepEqual(tab({ ...planning, ...estimate }), ["cost", false, ""]);
  assert.deepEqual(tab({ ...pile, ...planning }), ["foundation", false, "pile"]);
  assert.deepEqual(tab({ room: { attributes: { "openaec::system": { members: [] } } } }), ["systems", false, ""]);
  // Walls without a shape: the planning is what there is to see. With one, the model comes first.
  const wall = (more = {}) => ({ ...planning, wall: { attributes: ifc("IfcWall", more) } });
  assert.deepEqual(tab(wall()), ["planning", false, "wall"]);
  assert.deepEqual(tab(wall({ "usd::usdgeom::mesh": mesh })), ["model", true, "wall"]);
  assert.deepEqual(tab({ wall: { attributes: ifc("IfcWall") } }), ["model", false, "wall"]);
});

test("a package with nothing to show says what it holds", () => {
  const p = project({ a: { attributes: ifc("IfcMaterial") }, b: { attributes: ifc("IfcMaterial") }, c: { attributes: name("x") }, d: {} });
  validateProjection(p);
  assert.equal(projectPresentation(p, "nl-NL"), undefined);
  assert.deepEqual(packageContents(p), [["IfcMaterial", 2], ["bsi::ifc::prop::Name", 1]]);
});

test("a planning and an estimate without a model reach their Studio under their own names", () => {
  const p = project({ ...planning, ...estimate });
  validateProjection(p);
  assert.equal(projectName(p), "Extension");
  assert.equal(projectName(house()), "House");
  assert.equal(projectName(project(estimate)), undefined);
  assert.match(studioFile("planner", p).contents, /IFCPROJECT\([^\n]*'Extension'/);
  assert.match(studioFile("planner", project({ pour: planning.pour })).contents, /IFCPROJECT\([^\n]*'urn:test'/);
  const [row] = JSON.parse(studioFile("calc", p).contents).items;
  assert.deepEqual([row.description, row.quantity, row.total], ["Excavate", 4, 100]);
  assert.deepEqual(JSON.parse(row.notes).ifcx.elements, []);
  // Without a model the activity itself is what one selects.
  assert.equal(selectionFor(p, "cure", "pour"), "cure");
});
