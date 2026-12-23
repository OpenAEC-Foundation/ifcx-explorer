import "./initialize-inspector";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readBeatrix, packageUrl } from "../src/inspect/beatrix";
import { dict, composeLayers } from "../src/inspect/document";
import { workData } from "../src/inspect/work";
import { plan } from "../src/inspect/plan";
import { createInspector } from "../src/inspect/api";

test("one Beatrix package connects the model, projected lines, schedule and priced items", async () => {
  const bytes = readFileSync(packageUrl);
  const layers = await readBeatrix(new Blob([bytes]));
  assert.deepEqual(
    layers.map((l) => l.name),
    [
      "openaec.ifcx",
      "beatrix.ifcx",
      "project.ifcx",
      "begane-grond.ifccad",
      "projectie.ifcx",
      "work.ifcx",
      "planning.ifcx",
      "quantities.ifcx",
      "budget.ifcx",
    ],
  );
  const model = composeLayers(layers, {});
  assert.equal(model.nodes.size, 14194);
  const project = model.nodes.get("/beatrix")!;
  const drawing = [...model.nodes.values()].find((n) => n.kind === "drawing")!;
  assert.equal(project.title, "Beatrix");
  assert.deepEqual(
    { ...dict(project.raw.children) },
    {
      model: "/project",
      drawing: drawing.path,
      planning: "/planning",
      budget: "/estimates",
    },
  );
  assert.equal(model.nodes.get("/planning")?.outgoing.length, 22);
  assert.equal(model.conflicts.size, 0);
  assert.equal(model.mismatch, false);
  assert.equal(plan(model)?.count, 4562);
  const nodes = [...model.nodes.values()];
  const lines = nodes.filter((n) => n.kind === "lineSegment");
  assert.equal(lines.length, 4562);
  assert.deepEqual(
    lines.map((n) => n.title),
    lines.map((_, i) => "Line " + (i + 1)),
  );
  assert.deepEqual(
    nodes.filter((n) => n.kind === "layer").map((n) => n.title),
    ["0", "A-Doorsnede"],
  );
  assert.equal(nodes.find((n) => n.kind === "layout")?.title, "Model");
  const view = nodes.find((n) => n.attrs["openaec::projection::view"])!;
  assert.equal(
    dict(view.attrs["openaec::projection::view"]).source,
    "/project",
  );
  assert.equal(
    dict(view.attrs["openaec::projection::view"]).storey,
    "/storeys/ground",
  );
  assert.equal(view.incoming.length, 4562);
  assert.equal(
    dict(view.attrs["openaec::projection::view"]).direction,
    "negativeZ",
  );
  let edges = 0;
  for (const n of nodes) {
    const source = dict(n.attrs["openaec::projection::source"]);
    if (!source.view) continue;
    assert.equal(source.view, view.path);
    assert.equal(source.role, "Cut");
    for (const id of source.elements as string[]) {
      assert(model.nodes.get(id)?.incoming.some((e) => e.from === n.path));
      edges++;
    }
  }
  assert.equal(edges, 5053);
  const w = workData(model);
  assert.equal(w.tasks.length, 22);
  assert.equal(
    nodes.filter((n) => n.attrs["openaec::planning::sequence"]).length,
    5,
  );
  assert.equal(w.count, 2703);
  assert.equal(w.totals.get("EUR"), 39744312);
  assert.equal(w.groups.length, 22);
  for (const group of w.groups) {
    const activity = w.tasks.find((t) => t.works.includes(group.work))!;
    assert.deepEqual(
      new Set(group.lines.map((l) => l.element)),
      activity.elements,
    );
    for (const l of group.lines) {
      const item = model.nodes.get(l.path)!;
      assert.equal(dict(item.attrs["openaec::calc::price"]).total, l.total);
      assert.equal(
        dict(item.attrs["openaec::calc::estimateLine"]).quantity,
        l.value,
      );
      assert(model.nodes.has(l.element));
    }
  }
  assert.equal(model.issues.length, 0);
  assert.equal(model.unavailable.length, 0);
  assert.equal(model.nodes.get("/project")?.kind, "IfcProject");
  assert.equal(
    [...model.nodes.values()].filter((n) => n.path.startsWith("/elements/"))
      .length,
    2848,
  );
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
