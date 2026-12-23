import "./initialize-inspector";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readBeatrix, packageUrl } from "../src/inspect/beatrix";
import { parseFile, composeLayers } from "../src/inspect/document";
import { createInspector } from "../src/inspect/api";

test("the IFC-only Beatrix archive preserves all storeys, physical identities and original triangle meshes", async () => {
  const bytes = readFileSync(packageUrl);
  const { text, library } = await readBeatrix(new Blob([bytes]));
  const doc = parseFile(text, true);
  const model = composeLayers(
    [{ doc, name: "beatrix.ifcx.zip", bytes: bytes.length, enabled: true }],
    library,
  );
  assert.equal(model.nodes.size, 4124);
  assert.equal(model.issues.length, 0);
  assert.equal(model.unavailable.length, 0);
  assert.equal(model.nodes.get("/project")?.kind, "IfcProject");
  assert.equal(
    [...model.nodes.values()].filter((n) => n.path.startsWith("/elements/"))
      .length,
    2848,
  );
  // Pile Plan data stays in the reference archive, its load points are not here.
  for (const key of ["openaec::pile", "openaec::foundation::pile"])
    assert.ok(![...model.nodes.values()].some((n) => key in n.attrs), key);
  const { execute } = createInspector(model);
  const scene = execute("geometry.scene", {});
  assert.equal(scene.instances.length, 2746);
  assert.equal(scene.skipped, 0);
  assert.equal(Object.keys(scene.levels).length, 4);
  assert.equal(new Set(scene.instances.map((i) => i.path)).size, 2746);
  assert.ok(scene.instances.every((i) => i.storey && scene.levels[i.storey]));
  assert.equal(
    Object.values(scene.shapes).reduce((n, s) => n + s.indices.length / 3, 0),
    1499856,
  );
  const { path } = scene.instances[0];
  const mesh = execute("object.inspect", { path }).attributes[
    "usd::usdgeom::mesh"
  ];
  assert.deepEqual(
    mesh,
    execute("attribute.history", { path, key: "usd::usdgeom::mesh" })[0].value,
  );
  bytes[4096] ^= 1;
  await assert.rejects(readBeatrix(new Blob([bytes])), /package/);
});
