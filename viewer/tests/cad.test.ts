import { test } from "node:test";
import assert from "node:assert/strict";
import {
  validateCadPreview,
  mappedSelection,
  nativeSelection,
  CadDocumentController,
  assertCadCacheCurrent,
} from "../src/cad-state.ts";
const preview: any = {
  format: "DXF",
  lengthUnit: "mm",
  encoding: "base64",
  sha256: "a".repeat(64),
  data: "YQ==",
  mappings: [{ entity: "/cad/d1/e1", handle: "ABC", layout: "Model" }],
};
const project: any = {
  nodes: {
    "/cad/d1/e1": {
      path: "/cad/d1/e1",
      attributes: { "ifccad::entity": {}, "openaec::drawingRef": "/cad/d1" },
    },
  },
  links: [{ source: "/cad/d1/e1", target: "/elements/a", relation: "depicts" }],
};
test("CAD mappings reject malformed values, duplicates and foreign drawing entities", () => {
  validateCadPreview(preview, project, "/cad/d1");
  for (const value of [
    null,
    false,
    {
      ...preview,
      mappings: [{ entity: "/other", handle: "ABC", layout: "Model" }],
    },
    { ...preview, mappings: [...preview.mappings, ...preview.mappings] },
    { ...preview, mappings: [{ ...preview.mappings[0], handle: "0" }] },
    { ...preview, sha256: "x" },
  ])
    assert.throws(() => validateCadPreview(value, project, "/cad/d1"));
  assert.equal(
    mappedSelection(preview, project, "/elements/a", ""),
    preview.mappings[0],
  );
  assert.equal(nativeSelection(preview, ["000abc"], "Model"), "/cad/d1/e1");
  for (const [handles, layout] of [
    [["BAD"], "Model"],
    [["ABC"], "Other"],
    [[], "Model"],
    [["ABC", "BAD"], "Model"],
  ] as const)
    assert.equal(nativeSelection(preview, handles, layout), undefined);
});
test("stale native geometry/text or changed source units cannot reuse a CAD cache", () => {
  const p: any = {
    ...project,
    nodes: {
      ...project.nodes,
      "/cad/d1": { attributes: { "ifccad::drawing": { lengthUnit: "mm" } } },
    },
    warnings: [],
  };
  assertCadCacheCurrent(p, "/cad/d1");
  p.warnings = [{ code: "STALE_DERIVATION", node: "/cad/d1" }];
  assert.throws(() => assertCadCacheCurrent(p, "/cad/d1"), /Verouderde/);
  p.warnings = [];
  p.nodes["/cad/d1"].attributes["ifccad::drawing"].lengthUnit = "m";
  assert.throws(() => assertCadCacheCurrent(p, "/cad/d1"), /eenheid/);
});
test("selection and tab reopening reuse document; late open cannot select a replaced sheet", async () => {
  let release: any;
  const calls: any[] = [];
  const session = {
    replaceGenerated: async (...args: any[]) => {
      calls.push(["open", ...args]);
      await new Promise((r) => (release = r));
      return { documentId: 7 };
    },
    selectGenerated: async (...args: any[]) => {
      calls.push(["select", ...args]);
    },
  };
  const c = new CadDocumentController(session);
  const opening = c.show(preview, "BG", preview.mappings[0]);
  c.invalidate();
  release();
  await opening;
  assert.equal(calls.filter((c) => c[0] === "select").length, 0);
  const next = c.show(preview, "BG", preview.mappings[0]);
  await new Promise((r) => setTimeout(r, 0));
  // The same checked cache stays open even after hide/show.
  await next;
  await c.show(preview, "BG", preview.mappings[0]);
  assert.equal(calls.filter((c) => c[0] === "open").length, 1);
  assert.equal(calls.filter((c) => c[0] === "select").length, 1);
});
test("unchanged model selection preserves user paper layout after hide and sheet switches", async () => {
  let layout = "Model",
    opens = 0,
    selections = 0;
  const c = new CadDocumentController({
    replaceGenerated: async () => {
      opens++;
    },
    selectGenerated: async (_handles, newLayout) => {
      layout = newLayout;
      selections++;
    },
  });
  await c.show(preview, "BG", preview.mappings[0]);
  layout = "BG-01";
  c.invalidate();
  await c.show(preview, "BG", preview.mappings[0]);
  assert.equal(layout, "BG-01");
  assert.equal(opens, 1);
  assert.equal(selections, 1);
  await c.show(preview, "BG", {
    entity: "/cad/d1/e2",
    handle: "ABD",
    layout: "Model",
  });
  assert.equal(layout, "Model");
  assert.equal(selections, 2);
});
test("selected source room resolves its own drawing text before the retained physical wall", () => {
  const room = { entity: "/cad/d1/e2", handle: "ABD", layout: "Model" };
  const v: any = { ...preview, mappings: [...preview.mappings, room] };
  const p: any = {
    ...project,
    links: [
      ...project.links,
      { source: room.entity, target: "/spaces/0.03", relation: "annotates" },
    ],
  };
  assert.equal(mappedSelection(v, p, "/elements/a", "/spaces/0.03"), room);
});

test("clearing a selection absent from this sheet preserves its paper layout", async () => {
  let layout = "Model";
  let handles: string[] = [];
  const controller = new CadDocumentController({
    replaceGenerated: async () => {},
    selectGenerated: async (next, requested) => {
      handles = next;
      if (requested !== undefined) layout = requested;
    },
  });
  await controller.show(preview, "BG", preview.mappings[0]);
  layout = "BG-01";
  controller.invalidate();
  await controller.show(preview, "BG");
  assert.deepEqual(handles, []);
  assert.equal(layout, "BG-01");
});

// One model object can be represented by several separate native CAD entities.
test("model-to-CAD selection includes all linked geometry in the chosen space", async () => {
  const api = await import("../src/cad-state");
  const v: any = {
    ...preview,
    mappings: [
      ...preview.mappings,
      { entity: "/cad/d1/e2", handle: "ABD", layout: "Model" },
      { entity: "/cad/d1/e3", handle: "ABE", layout: "Paper" },
    ],
  };
  const p: any = {
    ...project,
    links: [
      ...project.links,
      { source: "/cad/d1/e2", target: "/elements/a", relation: "depicts" },
      { source: "/cad/d1/e3", target: "/elements/a", relation: "depicts" },
    ],
  };
  assert.deepEqual(
    api.mappedSelections(v, p, "/elements/a", "/elements/a"),
    v.mappings.slice(0, 2),
  );
  assert.deepEqual(api.mappedSelections(v, p, "/elements/a", "/cad/d1/e2"), [
    v.mappings[1],
  ]);
  p.nodes["/room"] = { attributes: { "openaec::space": {} } };
  assert.deepEqual(api.mappedSelections(v, p, "/elements/a", "/room"), []);
});
