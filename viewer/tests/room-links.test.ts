import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { Project } from "../src/project.ts";
const fixture = (): Project => ({
  manifest: { projectId: "room-test" },
  documents: [],
  warnings: [],
  nodes: {
    "/r/a": {
      path: "/r/a",
      attributes: {
        "openaec::space": { storey: "/storeys/ground" },
        "openaec::label": "Room A",
      },
    },
    "/r/b": {
      path: "/r/b",
      attributes: {
        "openaec::space": { storey: "/storeys/ground" },
        "openaec::label": "Room B",
      },
    },
    "/wall": {
      path: "/wall",
      attributes: {
        "openaec::element": { sourceClass: "IfcWall", role: "component", storey: "/storeys/ground" },
        "openaec::bounds": [
          [2, -2, 0],
          [2.2, 2, 3],
        ],
      },
    },
    "/floor": {
      path: "/floor",
      attributes: {
        "openaec::element": { sourceClass: "IfcWall", role: "component", storey: "/storeys/ground" },
        "openaec::bounds": [
          [-20, -20, -0.2],
          [20, 20, 0],
        ],
      },
    },
    "/storeys/ground": {
      path: "/storeys/ground",
      attributes: { "openaec::spatial": { elevationM: 0 } },
    },
    "/cad/d1": { path: "/cad/d1", attributes: { "openaec::drawing": {} } },
    "/cad/text": {
      path: "/cad/text",
      attributes: {
        "openaec::drawingRef": "/cad/d1",
        "ifccad::geom::placement": { origin: [0, 0, 0] },
      },
    },
    "/reg": {
      path: "/reg",
      attributes: {
        "openaec::spaceRegistration": {
          version: 1,
          status: "checked-shared-element-placement-controls",
          drawing: "/cad/d1",
          controlCount: 3,
          maxResidualM: 0,
          sourceToModelXY: [
            [0, -0.001, 0],
            [0.001, 0, 0],
          ],
          controls: [],
        },
      },
    },
    "/ctx/a": {
      path: "/ctx/a",
      attributes: {
        "openaec::spaceContext": {
          version: 1,
          status: "derived-spatial-context",
          room: "/r/a",
          drawing: "/cad/d1",
          annotation: "/cad/text",
          registration: "/reg",
          anchor: [0, 0, 0],
          sourcePositionMm: [0, 0],
          focusBounds: [
            [-2, -2, -0.25],
            [2, 2, 3],
          ],
          radiusM: 4,
          method: "Source room label, indicative spatial association",
          members: [
            {
              element: "/wall",
              role: "wall",
              evidence: "section-rays",
              samples: 10,
              minDistanceM: 2,
            },
            {
              element: "/floor",
              role: "floor",
              evidence: "projected-surface",
              samples: 1,
              minDistanceM: 0,
            },
          ],
        },
      },
    },
    "/ctx/b": {
      path: "/ctx/b",
      attributes: {
        "openaec::spaceContext": {
          version: 1,
          status: "derived-spatial-context",
          room: "/r/b",
          drawing: "/cad/d1",
          annotation: "/cad/text",
          registration: "/reg",
          anchor: [0, 0, 0],
          sourcePositionMm: [0, 0],
          focusBounds: [
            [-2, -2, -0.25],
            [2, 2, 3],
          ],
          radiusM: 4,
          method: "Source room label",
          members: [
            {
              element: "/wall",
              role: "wall",
              evidence: "section-rays",
              samples: 10,
              minDistanceM: 2,
            },
          ],
        },
      },
    },
  },
  links: [
    { source: "/ctx/a", target: "/r/a", relation: "contextFor" },
    { source: "/ctx/a", target: "/wall", relation: "associates" },
    { source: "/ctx/a", target: "/floor", relation: "associates" },
    { source: "/ctx/b", target: "/r/b", relation: "contextFor" },
    { source: "/ctx/b", target: "/wall", relation: "associates" },
    { source: "/cad/text", target: "/r/a", relation: "annotates" },
    { source: "/cad/text", target: "/r/b", relation: "annotates" },
  ],
});
test("source curation covers all37 rooms on both registered floors without exclusive containment", () => {
  const d = JSON.parse(
    readFileSync(
      new URL(
        "../../crates/ifcx-reference/data/room-contexts.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  assert.equal(d.contexts.length, 37);
  assert.equal(new Set(d.contexts.map((c: any) => c.room)).size, 37);
  assert.equal(d.registrations.ground.controlCount, 17);
  assert.equal(d.registrations.first.controlCount, 26);
  assert.ok(
    d.contexts.every(
      (c: any) =>
        c.status === "derived-spatial-context" && c.members.length > 0,
    ),
  );
  const count = new Map<string, number>();
  for (const c of d.contexts)
    for (const m of c.members)
      count.set(m.element, (count.get(m.element) ?? 0) + 1);
  assert.ok([...count.values()].some((n) => n > 1));
});
test("room selection expands to associated physical components and shared components keep both rooms", async () => {
  const { selectionPaths, roomsForElement, roomContext } = await import(
    "../src/room-links.ts"
  );
  const p = fixture();
  assert.deepEqual([...selectionPaths(p, "/r/a")].sort(), [
    "/floor",
    "/r/a",
    "/wall",
  ]);
  assert.deepEqual(
    roomsForElement(p, "/wall")
      .map((n) => n.path)
      .sort(),
    ["/r/a", "/r/b"],
  );
  assert.deepEqual([...selectionPaths(p, "/wall")], ["/wall"]);
  assert.equal(roomContext(p, "/unlinked"), undefined);
  assert.deepEqual(roomContext(p, "/r/a")?.focusBounds, [
    [-2, -2, -0.25],
    [2, 2, 3],
  ]);
});
test("context validation rejects malformed membership, false links, wrong floor and non-finite anchors", async () => {
  const { validateSpaceContext } = await import("../src/room-links.ts");
  const p = fixture();
  const original = p.nodes["/ctx/a"].attributes["openaec::spaceContext"];
  validateSpaceContext(p, "/ctx/a", original);
  for (const change of [
    (r: any) => (r.anchor[0] = NaN),
    (r: any) => (r.members[0].element = "/missing"),
    (r: any) => (r.members[0].role = "contains-everything"),
    (r: any) => r.members.push(r.members[0]),
    (r: any) => (r.focusBounds[1][0] = -3),
    (r: any) => (r.registration = "/missing"),
  ]) {
    const r = structuredClone(original);
    change(r);
    assert.throws(() => validateSpaceContext(p, "/ctx/a", r));
  }
  p.nodes["/wall"].attributes["openaec::element"].storey = "/storeys/first";
  assert.throws(() => validateSpaceContext(p, "/ctx/a", original));
});
test("room/context navigation preserves room identity rather than selecting the first shared member", async () => {
  const { selectionFor } = await import("../src/project.ts");
  const p = fixture();
  assert.equal(selectionFor(p, "/ctx/a", "/wall"), "/r/a");
});

test("stale contexts stop driving highlights and reverse room choices", async () => {
  const { roomContext, selectionPaths, roomsForElement } = await import(
    "../src/room-links.ts"
  );
  const p = fixture();
  p.warnings.push({
    code: "STALE_DERIVATION",
    node: "/ctx/a",
    message: "source changed",
  });
  assert.equal(roomContext(p, "/r/a"), undefined);
  assert.deepEqual([...selectionPaths(p, "/r/a")], ["/r/a"]);
  assert.deepEqual(
    roomsForElement(p, "/wall").map((n) => n.path),
    ["/r/b"],
  );
});
test("registration rejects non-numeric and non-finite model placement cells", async () => {
  const { validateSpaceRegistration } = await import("../src/room-links.ts");
  const p = fixture();
  p.nodes["/control3"] = {
    path: "/control3",
    attributes: { "openaec::reference::elementRole": "component" },
  };
  const reg = p.nodes["/reg"].attributes["openaec::spaceRegistration"];
  reg.controls = [
    { element: "/wall", sourceMm: [0, 0], modelM: [0, 0] },
    { element: "/floor", sourceMm: [10000, 0], modelM: [0, 10] },
    { element: "/control3", sourceMm: [0, 10000], modelM: [-10, 0] },
  ];
  for (const c of reg.controls)
    p.nodes[c.element].attributes["openaec::sourcePlacement"] = [
      [1, 0, 0, c.modelM[0]],
      [0, 1, 0, c.modelM[1]],
      [0, 0, 1, 0],
      [0, 0, 0, 1],
    ];
  validateSpaceRegistration(p, reg);
  for (const invalid of ["not-a-number", NaN, Infinity]) {
    p.nodes["/wall"].attributes["openaec::sourcePlacement"][0][3] = invalid;
    assert.throws(() => validateSpaceRegistration(p, reg));
  }
});
test("room view includes shared surfaces on another storey while respecting explicit search/category filters", async () => {
  const { roomDisplayPaths } = await import("../src/room-links.ts");
  const p = fixture();
  p.nodes["/ceiling"] = {
    path: "/ceiling",
    attributes: { "openaec::element": { sourceClass: "IfcWall", role: "component", storey: "/storeys/first" } },
  };
  p.nodes["/ctx/a"].attributes["openaec::spaceContext"].members.push({
    element: "/ceiling",
    role: "ceiling",
    evidence: "projected-surface",
    samples: 1,
    minDistanceM: 3.32,
  });
  assert.deepEqual(
    [
      ...roomDisplayPaths(p, "/r/a", ["/wall"], { storey: "/storeys/ground" }),
    ].sort(),
    ["/ceiling", "/floor", "/wall"],
  );
  assert.deepEqual(
    [
      ...roomDisplayPaths(p, "/r/a", ["/wall"], {
        storey: "/storeys/ground",
        category: "Walls",
      }),
    ],
    ["/wall"],
  );
  assert.deepEqual(
    [...roomDisplayPaths(p, "/r/a", ["/wall"], { storey: "/storeys/first" })],
    ["/wall"],
  );
});

test("native room annotation origins must be finite3D vectors before source comparison", async () => {
  const { validateSpaceContext } = await import("../src/room-links.ts");
  const p = fixture();
  const c = p.nodes["/ctx/a"].attributes["openaec::spaceContext"];
  for (const origin of [
    ["not-a-number", 0, 0],
    [NaN, 0, 0],
    [0, Infinity, 0],
    [0],
    [0, 0, 0, 0],
  ]) {
    p.nodes["/cad/text"].attributes["ifccad::geom::placement"].origin = origin;
    assert.throws(() => validateSpaceContext(p, "/ctx/a", c));
  }
});
