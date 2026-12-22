import "./initialize-inspector";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { composeLayers, parseFile } from "../src/inspect/document";
import { createInspector } from "../src/inspect/api";
import { meshKey } from "../src/inspect/geometry";

function layer(text: string) {
  return {
    doc: parseFile(text),
    bytes: text.length,
    enabled: true,
    name: "input.ifcx",
  };
}
function scene(data: unknown[]) {
  return createInspector(
    composeLayers([layer(JSON.stringify({ header: {}, data }))], {}),
  ).execute("geometry.scene", {});
}
const mesh = {
  points: [
    [0, 0, 0],
    [1, 0, 0],
    [0, 1, 0],
  ],
  faceVertexIndices: [0, 1, 2],
};
test("placements compose from local to parent, reusing one shape across instances", () => {
  const data = scene([
    {
      path: "root",
      children: { a: "a", b: "b" },
      attributes: {
        "usd::xformop": {
          transform: [
            [0, 1, 0, 0],
            [-1, 0, 0, 0],
            [0, 0, 1, 0],
            [10, 0, 0, 1],
          ],
        },
      },
    },
    {
      path: "type",
      children: { Body: "body" },
      attributes: { "bsi::ifc::class": { code: "IfcWindow" } },
    },
    {
      path: "a",
      inherits: { t: "type" },
      attributes: {
        "usd::xformop": {
          transform: [
            [1, 0, 0, 0],
            [0, 1, 0, 0],
            [0, 0, 1, 0],
            [2, 0, 1, 1],
          ],
        },
      },
    },
    { path: "b", inherits: { t: "type" } },
    { path: "body", attributes: { [meshKey]: mesh } },
  ]);
  assert.deepEqual(Object.keys(data.shapes), ["body"]);
  assert.deepEqual(
    data.instances.map((i) => [i.path, ...i.matrix.slice(12)]),
    [
      ["a", 10, 2, 1, 1],
      ["b", 10, 0, 0, 1],
    ],
  );
});
test("hidden shapes stay hidden and invalid placements, indices and cycles are skipped", () => {
  const { instances, skipped } = scene([
    { path: "root", children: { branch: "cycle" } },
    { path: "cycle", children: { back: "cycle" } },
    {
      path: "invalid",
      attributes: { [meshKey]: { ...mesh, faceVertexIndices: [0, 1, 9] } },
    },
    {
      path: "bad",
      attributes: { [meshKey]: mesh, "usd::xformop": { transform: [[1]] } },
    },
    {
      path: "hidden",
      attributes: {
        [meshKey]: mesh,
        "usd::usdgeom::visibility": { visibility: "invisible" },
      },
    },
  ]);
  assert.equal(instances.length, 0);
  assert.equal(skipped, 3);
});
const hello = ["hello-wall", "hello-wall-add-specific-fire-rating"].map(
  (n) => new URL("../generated/hello-wall/" + n + ".ifcx", import.meta.url),
);
test(
  "IFC5 Hello Wall has two openings with separate window placements and fire ratings",
  { skip: !hello.every((p) => existsSync(p)) },
  () => {
    const layers = hello.map((p) => layer(readFileSync(p, "utf8")));
    const inspector = createInspector(composeLayers(layers, {}));
    const data = inspector.execute("geometry.scene", {});
    const visible = data.instances.filter((i) => !i.space);
    assert.equal(data.skipped, 0);
    assert.equal(visible.length, 5);
    assert.equal(data.instances.length, 6);
    assert.equal(data.shapes[visible[0].mesh].indices.length / 3, 52);
    assert.deepEqual(
      visible
        .slice(1)
        .map((i) => [
          i.title,
          i.rating,
          i.inherited,
          i.matrix[12].toFixed(3),
          i.matrix[14],
        ]),
      [
        ["Window", "R30", true, "1.768", 1],
        ["Window", "R30", true, "1.768", 1],
        ["Window_001", "R60", false, "4.947", 1],
        ["Window_001", "R60", false, "4.947", 1],
      ],
    );
    assert.equal(visible[2].opacity, 0.3);
    data.shapes[visible[0].mesh].indices.length = 0;
    assert.equal(
      inspector.execute("geometry.scene", {}).shapes[visible[0].mesh].indices
        .length,
      156,
    );
  },
);
