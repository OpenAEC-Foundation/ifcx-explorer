import "./initialize-inspector";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readBeatrix, packageUrl } from "../src/inspect/beatrix";
import { dict, composeLayers, parseFile } from "../src/inspect/document";
import { workData, selectionLinks } from "../src/inspect/work";
import { plan } from "../src/inspect/plan";
import { pileData } from "../src/inspect/piles";
import { createInspector } from "../src/inspect/api";

test("Beatrix links dimensions, projected lines, piles, tasks and costs to one model", async () => {
  const bytes = readFileSync(packageUrl);
  const layers = await readBeatrix(new Blob([bytes]));
  assert.deepEqual(
    layers.map((l) => l.name),
    [
      "openaec.ifcx",
      "project.ifcx",
      "model.ifcx",
      "begane-grond.ifccad",
      "projectie.ifcx",
      "work.ifcx",
      "planning.ifcx",
      "quantities.ifcx",
      "budget.ifcx",
      "piles.ifcx",
    ],
  );
  const model = composeLayers(layers, {});
  assert.equal(model.nodes.size, 14250);
  assert.equal(model.nodes.has("/beatrix"), false);
  const project = model.nodes.get("/project")!;
  const ifc = model.nodes.get("/model")!;
  assert.equal(ifc.kind, "IfcProject");
  assert.equal(ifc.title, "IFC-gebouwmodel");
  assert.equal(dict(ifc.raw.children).site, "/site");
  const drawing = [...model.nodes.values()].find((n) => n.kind === "drawing")!;
  assert.equal(project.title, "Beatrix");
  assert.notEqual(project.kind, "IfcProject");
  assert.deepEqual(
    { ...dict(project.raw.children) },
    {
      model: ifc.path,
      drawing: drawing.path,
      planning: "/planning",
      budget: "/estimates",
      pilePlan: "/pile-plan",
    },
  );
  assert.equal(model.nodes.get("/planning")?.outgoing.length, 22);
  assert.equal(model.conflicts.size, 0);
  assert.equal(model.mismatch, false);
  const preview = plan(model)!;
  assert.equal(preview.count, 4571);
  assert.match(preview.svg, /Plattegrond begane grond/);
  for (const size of [4518, 4300, 3889, 12707, 9300, 11110])
    assert.ok(preview.svg.includes(">" + size + "</text>"));
  const nodes = [...model.nodes.values()];
  const dimensions = nodes.filter((n) => n.kind === "dimension");
  assert.equal(dimensions.length, 6);
  for (const dim of dimensions) {
    const anchors = dim.outgoing.filter((e) =>
      e.field.startsWith("ifccad::dimension.associations["),
    );
    assert.equal(anchors.length, 2);
    for (const edge of anchors) {
      const line = model.nodes.get(edge.to)!;
      assert.ok(line.attrs["openaec::projection::source"]);
      assert.ok(line.incoming.includes(edge));
    }
    assert.ok(!dim.attrs["openaec::projection::source"]);
  }
  const texts = nodes.filter((n) => n.kind === "text");
  assert.equal(texts.length, 3);
  for (const note of texts) {
    assert.ok(!note.attrs["openaec::projection::source"]);
    assert.ok(
      note.outgoing.every((e) =>
        ["ifccad::entity::layer", "ifccad::text::style"].includes(e.field),
      ),
    );
  }
  // The IFC layer itself carries no Pile Plan data.
  assert.ok(
    !layers
      .find((l) => l.name === "model.ifcx")!
      .doc.data.some((n) => "openaec::foundation::pile" in dict(n.attributes)),
  );
  const foundation = pileData(model)!;
  assert.deepEqual(
    [
      foundation.piles.length,
      foundation.loads.length,
      foundation.cpts.length,
      foundation.missing,
    ],
    [36, 36, 6, 0],
  );
  for (const pile of foundation.piles) {
    const item = model.nodes.get(pile.path)!;
    assert.equal(item.kind, "IfcPile");
    assert.ok(item.attrs["usd::usdgeom::mesh"]);
    assert.ok(item.outgoing.some((e) => e.to === pile.load));
  }
  const lines = nodes.filter((n) => n.kind === "lineSegment");
  assert.equal(lines.length, 4562);
  assert.deepEqual(
    lines.map((n) => n.title),
    lines.map((_, i) => "Line " + (i + 1)),
  );
  assert.deepEqual(
    nodes.filter((n) => n.kind === "layer").map((n) => n.title),
    ["0", "A-Doorsnede", "A-Maatvoering", "A-Tekst"],
  );
  assert.equal(nodes.find((n) => n.kind === "layout")?.title, "Model");
  const view = nodes.find((n) => n.attrs["openaec::projection::view"])!;
  assert.equal(dict(view.attrs["openaec::projection::view"]).source, ifc.path);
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
  const measure = dimensions[1];
  const selected = selectionLinks(model, w, measure.path);
  const anchors = lines.filter((n) => selected.has(n.path));
  assert.equal(anchors.length, 2);
  const elementPaths = dict(anchors[0].attrs["openaec::projection::source"])
    .elements as string[];
  for (const id of elementPaths) {
    assert.ok(selected.has(id));
    const fromObject = selectionLinks(model, w, id);
    assert.ok(fromObject.has(anchors[0].path));
    assert.ok(fromObject.has(measure.path));
    const fromLine = selectionLinks(model, w, anchors[0].path);
    assert.ok(fromLine.has(id));
    assert.ok(fromLine.has(measure.path));
    assert.ok(!fromLine.has(anchors[1].path));
  }
  assert.equal(selectionLinks(model, w, texts[0].path).size, 1);
  const pile = foundation.piles[0];
  assert.ok(selectionLinks(model, w, pile.load!).has(pile.path));
  const line = w.groups
    .flatMap((g) => g.lines)
    .find((l) => elementPaths.includes(l.element))!;
  assert.ok(selectionLinks(model, w, line.path).has(anchors[0].path));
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
  assert.deepEqual(
    model.issues.map((i) => [i.field, i.reason]).slice(0, 5),
    [],
  );
  assert.equal(model.unavailable.length, 0);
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

test("a later line endpoint moves an associative dimension without editing its saved definition", async () => {
  const layers = (
    await readBeatrix(new Blob([readFileSync(packageUrl)]))
  ).filter((l) => ["openaec.ifcx", "begane-grond.ifccad"].includes(l.name));
  const override = JSON.stringify({
    header: { ifcxVersion: "ifcx_alpha" },
    imports: [],
    schemas: {},
    data: [
      {
        path: "e6576958-66e2-85b2-86fd-442000000300",
        attributes: {
          "ifccad::geom::lineSegment": {
            start: [12414, 79],
            end: [12414, 150],
          },
        },
      },
    ],
  });
  const updated = composeLayers(
    [
      ...layers,
      {
        doc: parseFile(override),
        name: "shift.ifcx",
        bytes: override.length,
        enabled: true,
      },
    ],
    {},
  );
  const drawing = plan(updated)!;
  assert.match(drawing.svg, />4400<\/text>/);
  assert.doesNotMatch(drawing.svg, />4300<\/text>/);
});
