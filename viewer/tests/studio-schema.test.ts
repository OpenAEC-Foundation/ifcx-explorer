import { test } from "node:test";
import assert from "node:assert/strict";
import { projectIndex, relatedObjects, validateProjection, type Project } from "../src/project.ts";
import { readAttribute, studioAttributes as keys, studioSchemaVersion } from "../src/studio-attributes.ts";
import { elementPile } from "../src/model-elements.ts";
import { studioFile } from "../src/studios/adapters.ts";
import { studioSelection } from "../src/studios/selection.ts";
import { asPublished } from "./fixtures/published-names.ts";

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
    name: "Work", predefinedType: "CONSTRUCTION", start: "2027-01-01", endExclusive: "2027-01-02",
  } });
  add("load", { "openaec::foundation::loadPoint": { number: 12, x: 670, y: -40630, fed: 292 } });
  add("pile", {
    "bsi::ifc::class": { code: "IfcPile" },
    [keys.pile]: { loadPoint: "load", pileNumber: "12", pileSize: 219, tipLevel: -21.5 },
    "bsi::ifc::prop::Length": 18.97,
  });
  add("plan", {
    [keys.pilePlan]: { variantId: "test" },
    [keys.pilePlanInput]: {
      version: 1, status: "synthetic-integration-test", warning: "TEST", excludedExistingPiles: 0, cpts: [], capacities: [],
      loads: [{ element: "pile", number: 12, xMm: 670, yMm: -40630, designLoadKn: 292, diameterMm: 219, tipNapM: -21.5, status: "source-derived" }],
    },
  });
  add("view", { [keys.pilePlanView]: { plan: "plan", showGrid: true } });
  add("profile", { [keys.cptProfile]: {
    groundElevationM: -1.82, verticalCode: "31000", units: ["m", "MPa", "MPa"], samples: [[0.1, 2.3, 0.04]],
  } });
  add("foundation", { "openaec::foundation": { piles: ["pile"], soundings: ["profile"], sourceGroups: [] } });
  return project;
}

test("the pinned Studio fields are checked even if the package omitted its schema", () => {
  assert.equal(studioSchemaVersion, "2026.52.1");
  validateProjection(fixture());
  for (const [path, key, field, invalid] of [
    ["q", keys.quantity, "value", "6"],
    ["row", keys.estimateItem, "rate", Infinity],
    ["row", keys.estimateItem, "quantity", "work"],
    ["view", keys.pilePlanView, "showGrid", 1],
    ["view", keys.pilePlanView, "plan", "q"],
    ["view", keys.pilePlanView, "symbolScalePercent", 100.5],
    ["view", keys.pilePlanView, "foregroundLayer", "piles"],
    ["work", keys.activity, "start", null],
    ["work", keys.activity, "predefinedType", "BUILDING"],
    ["pile", keys.pile, "tipLevel", "-21.5"],
    ["plan", keys.pilePlanInput, "loads", [{ element: "pile" }]],
    ["profile", keys.cptProfile, "samples", [[0.1, 2.3]]],
    ["foundation", "openaec::foundation", "piles", ["wall"]],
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
  p.nodes.order = { path: "order", attributes: { [keys.sequence]: {
    relatingProcess: "before", relatedProcess: "work", sequenceType: "START_START", timeLag: "P2D", lagDurationType: "WORKTIME",
  } } };
  validateProjection(p);
  p.nodes.other = { ...p.nodes.wall, path: "other" };
  p.links.push({ ...p.links[1] }, { source: "work", relation: "documents", target: "other" });
  const result = studioFile("planner", p).contents;
  assert.equal(result.match(/=IFCRELSEQUENCE\(/g)?.length, 1);
  assert.match(result, /=IFCLAGTIME\(\$,\.PREDICTED\.,\$,IFCDURATION\('P2D'\),\.WORKTIME\.\)/);
  assert.match(result, /=IFCRELSEQUENCE\(.*\.START_START\./);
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

test("a sequence between anything but two activities is refused", () => {
  const p = fixture();
  p.nodes.order = { path: "order", attributes: { [keys.sequence]: {
    relatingProcess: "wall", relatedProcess: "work", sequenceType: "FINISH_START",
  } } };
  assert.throws(() => validateProjection(p), /relatingProcess/);
});

test("an activity with a time keeps it, and a part of a day is not rounded to days", () => {
  const p = fixture();
  Object.assign(p.nodes.work.attributes[keys.activity], { start: "2027-01-01T08:00:00", endExclusive: "2027-01-01T16:30:00", predefinedType: "INSTALLATION" });
  validateProjection(p);
  const result = studioFile("planner", p).contents;
  assert.match(result, /'PT510M','2027-01-01T08:00:00','2027-01-01T16:30:00'/);
  assert.match(result, /\.INSTALLATION\.\)/);
});

test("only a milestone may take no time, and it is a milestone in the IFC", () => {
  const p = fixture(), work = p.nodes.work.attributes[keys.activity];
  Object.assign(work, { start: "2027-01-01T17:00:00.000Z", endExclusive: "2027-01-01T17:00", isMilestone: true });
  validateProjection(p);
  const task = (contents: string) => /=IFCTASK\(.*/.exec(contents)![0];
  const milestone = studioFile("planner", p).contents;
  assert.match(milestone, /'P0D','2027-01-01T17:00:00','2027-01-01T17:00:00'/);
  assert.match(task(milestone), /,'1',\$,\$,\$,\.T\.,\$,#\d+,\.CONSTRUCTION\.\);$/);
  delete work.isMilestone;
  assert.throws(() => studioFile("planner", p), /(venster|window).*"Work"/);
  work.endExclusive = "2027-01-01T18:00:00";
  assert.match(task(studioFile("planner", p).contents), /\.F\.,\$,#\d+,\.CONSTRUCTION\.\);$/);
  Object.assign(work, { isMilestone: true, endExclusive: "2027-01-01T16:00:00" });
  assert.throws(() => studioFile("planner", p), /(venster|window).*"Work"/);
});

test("the Planner export says which task has no date", () => {
  const missing = (...gone: string[]) => {
    const p = fixture();
    for (const field of gone) delete p.nodes.work.attributes[keys.activity][field];
    validateProjection(p);
    return () => studioFile("planner", p);
  };
  assert.throws(missing("start"), /"Work" (heeft geen begindatum|has no start date)$/);
  assert.throws(missing("endExclusive"), /"Work" (heeft geen einddatum|has no end date)$/);
  assert.throws(missing("start", "endExclusive"), /"Work" (heeft geen begindatum en einddatum|has no start date and end date)$/);
});

test("a package published with the v2026.52.0 names opens with every value the current one shows", () => {
  const current = fixture();
  current.nodes.work.attributes["openaec::label"] = "Work";
  current.nodes.before = { path: "before", attributes: structuredClone(current.nodes.work.attributes) };
  current.nodes.order = { path: "order", attributes: { [keys.sequence]: {
    relatingProcess: "before", relatedProcess: "work", sequenceType: "FINISH_START",
  } } };
  current.nodes.existing = { path: "existing", attributes: {
    "bsi::ifc::class": { code: "IfcPile" }, "openaec::reference::phase": "existing",
    "usd::usdgeom::mesh": { points: [[2, 3, -8], [2.2, 3.2, -2]] },
  } };
  const old = asPublished(current), before = structuredClone(old);
  // The names and fields are those of the release itself, not merely unlike the current ones.
  assert.deepEqual(old.nodes.work.attributes[keys.activity], {
    start: "2027-01-01", endExclusive: "2027-01-02", status: "example", predecessor: "before",
  });
  assert.equal(old.nodes.pile.attributes["openaec::pile"].tipNapM, -21.5);
  assert.ok(old.nodes.plan.attributes["openaec::foundation::pilePlan"].loads);
  for (const p of [current, old]) {
    validateProjection(p);
    const index = projectIndex(p);
    assert.deepEqual(index.piles.map((n) => n.path), ["pile", "existing"]);
    assert.deepEqual(index.piles.map(elementPile).map((v) => JSON.parse(JSON.stringify(v))), [
      { status: "planned", tipNapM: -21.5, lengthM: 18.97, diameterMm: 219 }, { status: "existing" },
    ]);
    assert.deepEqual(index.predecessors.get("work")?.map((d) => [d.before, d.type]), [["before", "FINISH_START"]]);
    const [profile] = index.byAttribute.get(keys.cptProfile)!;
    assert.deepEqual(readAttribute(profile, keys.cptProfile).samples, [[0.1, 2.3, 0.04]]);
    assert.deepEqual(studioSelection(p, "pile", "pile")?.selection.ids, ["12"]);
    assert.deepEqual(studioSelection(p, "existing", "pile")?.selection.ids, ["existing"]);
  }
  for (const node of Object.values(current.nodes))
    if (node.attributes[keys.activity]) node.attributes["openaec::provenance"] = { status: "example", note: "" };
  for (const studio of ["planner", "calc", "pile"] as const)
    assert.deepEqual(studioFile(studio, current), studioFile(studio, old));
  assert.deepEqual(old, before);
});
