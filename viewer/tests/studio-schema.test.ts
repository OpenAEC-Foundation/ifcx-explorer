import { test } from "node:test";
import assert from "node:assert/strict";
import { relatedObjects, validateProjection, type Project } from "../src/project.ts";
import { studioAttributes as keys, studioSchemaVersion } from "../src/studio-attributes.ts";
import { studioFile } from "../src/studios/adapters.ts";
import { studioSelection } from "../src/studios/selection.ts";

function fixture(): Project {
  const project: Project = {
    manifest: { projectId: "urn:project:one" }, documents: [], warnings: [],
    links: [
      { source: "q", relation: "quantifies", target: "wall" },
      { source: "work", relation: "schedules", target: "wall" },
    ],
    nodes: {},
  };
  const add = (path: string, attributes: Record<string, unknown>) => {
    project.nodes[path] = { path, attributes };
  };
  add("/project", { "openaec::label": "Project" });
  add("wall", { "openaec::reference::elementRole": "component" });
  add("q", { [keys.quantity]: { formula: "2 * 3", value: 6, unit: "m²", status: "example" } });
  add("row", { [keys.estimateItem]: {
    quantity: "q", rate: 10, total: 60, unit: "EUR/m²", currency: "EUR",
    status: "example", assumption: "fictional",
  } });
  add("work", { [keys.activity]: {
    start: "2027-01-01", endExclusive: "2027-01-02", status: "example",
  } });
  add("pile", { "openaec::pile": { status: "planned" } });
  add("plan", { [keys.pilePlan]: { loads: [{ element: "pile", number: 12 }] } });
  add("view", { [keys.pilePlanView]: {
    plan: "plan", showGrid: true, showTipLevelRegions: true,
    symbolScalePercent: 100, foregroundLayer: "load-points",
  } });
  return project;
}

test("the pinned Studio fields are checked even if the package omitted its schema", () => {
  assert.equal(studioSchemaVersion, "2026.52.0");
  validateProjection(fixture());
  for (const [path, key, field, invalid] of [
    ["q", keys.quantity, "value", "6"],
    ["row", keys.estimateItem, "rate", Infinity],
    ["row", keys.estimateItem, "quantity", "work"],
    ["view", keys.pilePlanView, "showGrid", 1],
    ["view", keys.pilePlanView, "plan", "q"],
    ["work", keys.activity, "start", null],
    ["work", keys.activity, "predecessor", "wall"],
  ] as const) {
    const p = fixture();
    p.nodes[path].attributes[key][field] = invalid;
    assert.throws(() => validateProjection(p), new RegExp(field));
  }
});

test("Calc follows the quantity without adding a costs link or guessing across elements", () => {
  const p = fixture(), before = structuredClone(p);
  validateProjection(p);
  assert.deepEqual(studioSelection(p, "wall", "costs")?.selection.ids, ["row"]);
  assert.deepEqual(studioSelection(p, "wall", "quantifies")?.selection.ids, ["row"]);
  const row = JSON.parse(studioFile("calc", p).contents).items[0];
  assert.deepEqual(JSON.parse(row.notes).ifcx, {
    project: p.manifest.projectId, document: "row", elements: ["wall"],
  });
  assert.equal(row.quantityOrigin.sources[0].id, "q");
  assert.deepEqual(p, before);

  const ambiguous = fixture();
  ambiguous.nodes.other = { ...ambiguous.nodes.wall, path: "other" };
  ambiguous.links.push({ source: "q", relation: "quantifies", target: "other" });
  assert.throws(() => validateProjection(ambiguous), /costs/);
  const explicit = structuredClone(ambiguous);
  explicit.links.push({ source: "row", relation: "costs", target: "other" });
  validateProjection(explicit);
  assert.deepEqual(relatedObjects(explicit, "wall", "costs"), []);
  assert.equal(relatedObjects(explicit, "other", "costs").length, 1);
});

test("Planner separates predecessor and scheduled objects and counts each assignment once", () => {
  const p = fixture();
  p.nodes.before = { path: "before", attributes: structuredClone(p.nodes.work.attributes) };
  p.nodes.work.attributes[keys.activity].predecessor = "before";
  p.nodes.other = { ...p.nodes.wall, path: "other" };
  p.links.push({ ...p.links[1] }, { source: "work", relation: "documents", target: "other" });
  const result = studioFile("planner", p).contents;
  assert.equal(result.match(/=IFCRELSEQUENCE\(/g)?.length, 1);
  assert.match(result, /"document":"work","elements":\["wall"\]/);
  assert.deepEqual(studioSelection(p, "wall", "schedules")?.selection.ids, ["work"]);
});

test("Pile Plan selects by the plan attribute and refuses an ambiguous variant", () => {
  const p = fixture();
  assert.deepEqual(studioSelection(p, "pile", "pile")?.selection.ids, ["12"]);
  const multiple = fixture();
  multiple.nodes.second = { ...multiple.nodes.plan, path: "second" };
  assert.equal(studioSelection(multiple, "pile", "pile"), undefined);
  assert.throws(() => studioFile("pile", multiple), /Meerdere palenplannen|Multiple pile plans/);
});
