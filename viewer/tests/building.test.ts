import { test } from "node:test";
import assert from "node:assert/strict";
import {
  physicalObjects,
  physicalTarget,
  relatedObjects,
  selectionFor,
  costTotal,
  filteredObjects,
  projectIndex,
  validateProjection,
  selectionAboveCut,
  type Project,
} from "../src/project.ts";
const fixture = (): Project => ({
  manifest: { projectId: "building" },
  documents: [],
  warnings: [],
  nodes: {
    "/wall": {
      path: "/wall",
      attributes: {
        "openaec::element": {
          sourceClass: "IfcWall",
          category: "Wanden",
          storey: "/level",
          role: "leaf",
          phase: "unspecified",
          representation: "mesh",
          billable: true,
          materials: [],
        },
        "openaec::label": "Testmuur",
      },
    },
    "/assembly": {
      path: "/assembly",
      children: { part: "/wall" },
      attributes: {
        "openaec::element": {
          sourceClass: "IfcCurtainWall",
          category: "Gevels",
          storey: "/level",
          role: "assembly",
          phase: "unspecified",
          representation: "assembly",
          billable: false,
          materials: [],
        },
      },
    },
    "/level": {
      path: "/level",
      attributes: { "openaec::spatial": { kind: "storey", elevationM: 0 } },
    },
    "/room": {
      path: "/room",
      attributes: {
        "openaec::space": {
          number: "0.1",
          use: "Lesruimte",
          areaM2: 50,
          storey: "/level",
          boundaryStatus: "unavailable",
        },
      },
    },
    "/q": {
      path: "/q",
      attributes: {
        "openaec::quantity": {
          value: 2,
          unit: "m³",
          formula: "volume",
          status: "derived",
        },
      },
    },
    "/cost": {
      path: "/cost",
      attributes: {
        "openaec::estimate": {
          quantity: "/q",
          rate: 250,
          unit: "EUR/m³",
          currency: "EUR",
          total: 500,
          status: "example",
          assumption: "fictional",
        },
      },
    },
    "/cad": {
      path: "/cad",
      attributes: {
        "ifccad::geom::lineSegment": { start: [0, 0, 0], end: [1, 1, 0] },
      },
    },
  },
  links: [
    { source: "/cost", target: "/wall", relation: "costs" },
    { source: "/cad", target: "/wall", relation: "depicts" },
  ],
});
test("present null and false domain records are rejected before panel indexing", () => {
  for (const key of [
    "openaec::system",
    "openaec::pile",
    "openaec::sounding",
    "openaec::foundation",
    "openaec::appearance",
    "openaec::coverage",
    "openaec::drawingRef",
    "openaec::bounds",
  ])
    for (const value of [null, false]) {
      const p = fixture();
      p.nodes["/extra"] = { path: "/extra", attributes: { [key]: value } };
      assert.throws(
        () => validateProjection(p),
        /viewer-invoer/,
        `${key}=${value}`,
      );
    }
});
test("a selected roof above a cut is revealed without disabling a useful lower cut", () => {
  const p = fixture();
  p.nodes["/wall"].attributes["openaec::bounds"] = [
    [0, 0, 6.9],
    [5, 5, 7.1],
  ];
  assert.equal(selectionAboveCut(p, "/wall", 1.5), true);
  assert.equal(selectionAboveCut(p, "/wall", 7), false);
  assert.equal(selectionAboveCut(p, "/assembly", 1.5), true);
});
test("building assemblies remain physical identities; rooms are separate; filters use source level/category", () => {
  const p = fixture();
  assert.equal(physicalObjects(p).length, 2);
  assert.equal(
    filteredObjects(p, { storey: "/level", category: "Wanden", query: "muur" })
      .length,
    1,
  );
  assert.equal(filteredObjects(p, { query: "absent" }).length, 0);
  assert.equal(projectIndex(p), projectIndex(p));
});
test("explicit reference roles keep legacy building navigation and distinguish Suite authoring data", () => {
  const p = fixture();
  for (const path of ["/wall", "/assembly"]) {
    const a = p.nodes[path].attributes;
    const old = a["openaec::element"];
    delete a["openaec::element"];
    a["bsi::ifc::class"] = { code: old.sourceClass };
    a["openaec::reference::elementRole"] = old.role;
    a["openaec::reference::category"] = old.category;
    a["openaec::reference::phase"] = old.phase;
    a["openaec::provenance"] = {
      status: "source", note: "Fixture", sourceClass: old.sourceClass,
      representation: old.representation,
    };
  }
  p.nodes["/level"].children = { wall: "/wall", assembly: "/assembly" };
  p.nodes["/suite"] = {
    path: "/suite",
    attributes: { "openaec::element": [{ type: "Wall", parameters: {} }] },
  };
  validateProjection(p);
  assert.deepEqual(physicalObjects(p).map((n) => n.path), ["/wall", "/assembly"]);
  assert.deepEqual(filteredObjects(p, { storey: "/level", category: "Wanden" }).map((n) => n.path), ["/wall"]);
  assert.equal(physicalTarget(p, "/cad"), "/wall");
  assert.equal(selectionFor(p, "/cost", "/wall"), "/wall");
  assert.ok(Array.isArray(p.nodes["/suite"].attributes["openaec::element"]));
});

test("indexed reverse relations and generic unit costs preserve shared identity", () => {
  const p = fixture();
  assert.equal(physicalTarget(p, "/cad"), "/wall");
  assert.equal(selectionFor(p, "/cost", "/wall"), "/wall");
  assert.equal(relatedObjects(p, "/wall", "costs")[0].path, "/cost");
  assert.equal(costTotal(p), 500);
});
test("new domain shapes are checked independently of package schemas", () => {
  validateProjection(fixture());
  for (const [path, key, field, value] of [
    ["/cost", "openaec::estimate", "total", "injected"],
    ["/room", "openaec::space", "areaM2", "wrong"],
    ["/wall", "openaec::element", "storey", "/room"],
  ] as const) {
    const p = fixture();
    p.nodes[path].attributes[key][field] = value;
    assert.throws(() => validateProjection(p), /viewer-invoer/);
  }
});
test("connected IFCCAD polylines are supported with independently validated vertices", () => {
  const p = fixture();
  delete p.nodes["/cad"].attributes["ifccad::geom::lineSegment"];
  p.nodes["/cad"].attributes["ifccad::geom::planarPolyline"] = {
    vertices: [
      [0, 0],
      [1000, 0],
      [1000, 1000],
    ],
    closed: false,
  };
  validateProjection(p);
  p.nodes["/cad"].attributes["ifccad::geom::planarPolyline"].vertices[0] = [
    "bad",
    0,
  ];
  assert.throws(() => validateProjection(p), /viewer-invoer/);
});
test("nested register fields reject malformed shapes before replacing the current project", () => {
  for (const [key, value] of [
    ["openaec::system", { members: "bad" }],
    ["openaec::pile", { status: "planned", tipNapM: "bad" }],
    ["openaec::coverage", { issues: "bad" }],
  ] as const) {
    const p = fixture();
    p.nodes["/extra"] = { path: "/extra", attributes: { [key]: value } };
    assert.throws(() => validateProjection(p), /viewer-invoer/);
  }
  const p = fixture();
  p.nodes["/wall"].attributes["openaec::element"].materials = "bad";
  assert.throws(() => validateProjection(p), /viewer-invoer/);
});
test("unsupported IFCCAD placement cannot silently display at the wrong location", () => {
  const p = fixture();
  p.nodes["/cad"].attributes["ifccad::geom::placement"] = {
    origin: [10, 0, 0],
    xAxis: [1, 0, 0],
    yAxis: [0, 1, 0],
  };
  assert.throws(() => validateProjection(p), /IFCCAD-plaatsing/);
  p.nodes["/cad"].attributes["ifccad::geom::placement"].origin = [0, 0, 0];
  validateProjection(p);
});

test("native-only CAD accepts its own coordinate system while host metadata stays checked", () => {
  const p = fixture();
  p.nodes["/sheet"] = {
    path: "/sheet",
    attributes: {
      "openaec::drawing": {
        axis: 2,
        valueM: 1.2,
        name: "Source",
        kind: "plan",
        layout: "/layout",
        unit: "mm",
      },
    },
  };
  p.nodes["/layout"] = {
    path: "/layout",
    attributes: { "ifccad::layout": {} },
  };
  p.cadSources = {
    "/sheet": { name: "source.ifcx", data: "", sha256: "", rich: true },
  };
  Object.assign(p.nodes["/cad"].attributes, {
    "openaec::drawingRef": "/sheet",
    "ifccad::geom::placement": {
      origin: [10, 0, 0],
      xAxis: [0, 1, 0],
      yAxis: [-1, 0, 0],
    },
    "openaec::annotation": { kind: "source-geometry" },
    "openaec::measurement": {
      value: 6600,
      unit: "mm",
      method: "original-DWG-DIMENSION",
    },
  });
  validateProjection(p);
  p.cadSources["/sheet"].rich = false;
  assert.throws(() => validateProjection(p), /IFCCAD-plaatsing/);
  p.cadSources["/sheet"].rich = true;
  p.nodes["/cad"].attributes["openaec::annotation"].unit = 42;
  assert.throws(() => validateProjection(p), /annotation.unit/);
});
