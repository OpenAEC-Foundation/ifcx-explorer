import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
test("all37 rooms have compact display regions while source corridor area remains137.23", () => {
  const contexts = JSON.parse(
    readFileSync(
      new URL(
        "../../crates/ifcx-reference/data/room-contexts.json",
        import.meta.url,
      ),
      "utf8",
    ),
  ).contexts;
  assert.equal(contexts.length, 37);
  assert.ok(contexts.every((c: any) => c.displayRegion?.runs.length > 0));
  const rooms = JSON.parse(
    readFileSync(
      new URL(
        "../../examples/reference-school/models/context.ifcx",
        import.meta.url,
      ),
      "utf8",
    ),
  ).data;
  assert.equal(
    rooms.find((n: any) => n.path === "/spaces/0.03").attributes[
      "openaec::space"
    ].areaM2,
    137.23,
  );
});
test("room highlighting excludes shared floors but physical slab selection keeps whole-element highlighting", async () => {
  const { roomHighlightPaths } = await import("../src/room-links.ts");
  const p: any = {
    warnings: [],
    nodes: {
      "/room": { path: "/room", attributes: { "openaec::space": {} } },
      "/ctx": {
        path: "/ctx",
        attributes: {
          "openaec::spaceContext": {
            room: "/room",
            members: [
              { element: "/floor", role: "floor" },
              { element: "/wall", role: "wall" },
              { element: "/ceiling", role: "ceiling" },
            ],
          },
        },
      },
      "/floor": { path: "/floor", attributes: { "openaec::reference::elementRole": "component" } },
      "/wall": { path: "/wall", attributes: { "openaec::reference::elementRole": "component" } },
      "/ceiling": { path: "/ceiling", attributes: { "openaec::reference::elementRole": "component" } },
    },
    links: [],
  };
  assert.deepEqual([...roomHighlightPaths(p, "/room")].sort(), [
    "/room",
    "/wall",
  ]);
  assert.deepEqual([...roomHighlightPaths(p, "/floor")], ["/floor"]);
});
test("display grid validation rejects invalid intervals and non-finite or excessive dimensions", async () => {
  const { validateDisplayRegion, regionGeometry } = await import(
    "../src/room-region.ts"
  );
  const r = {
    version: 1,
    status: "derived-display-region",
    cellSizeM: 0.1,
    origin: [0, 0, 0.03],
    runs: [
      [0, 0, 2],
      [1, 0, 1],
    ],
    cellCount: 3,
    viewAreaM2: 0.03,
  };
  validateDisplayRegion(r);
  assert.equal(regionGeometry(r).length, 36);
  for (const mutate of [
    (r: any) => (r.origin[0] = NaN),
    (r: any) => (r.runs[0][2] = 0),
    (r: any) => r.runs.push([0, 1, 4]),
    (r: any) => (r.runs[0][1] = -1),
    (r: any) => (r.cellSizeM = 100),
    (r: any) => (r.cellCount = 999),
  ]) {
    const v = structuredClone(r);
    mutate(v);
    assert.throws(() => validateDisplayRegion(v));
  }
});
