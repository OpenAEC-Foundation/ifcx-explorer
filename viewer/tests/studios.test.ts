import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { studioFile } from "../src/studios/adapters.ts";
const w = await import("../generated/ifcx_wasm.js");
await w.default({
  module_or_path: readFileSync(
    new URL("../generated/ifcx_wasm_bg.wasm", import.meta.url),
  ),
});
const project = JSON.parse(
  w.load_project_zip(
    readFileSync(
      new URL("../public/reference-school.ifcx.zip", import.meta.url),
    ),
  ),
);
test("Calc exports once per priced leaf, exact total and persistent model identity", () => {
  const f = studioFile("calc", project),
    d = JSON.parse(f.contents);
  assert.equal(d.version, "2.2.0");
  assert.equal(d.items.length, 2703);
  assert.equal(
    Math.round(d.items.reduce((s: any, i: any) => s + i.total, 0) * 100),
    39744312,
  );
  assert.equal(new Set(d.items.map((i: any) => i.ifcGuid)).size, 2703);
  assert.ok(d.schedule.directCostsOnly);
  assert.ok(
    d.items.every(
      (i: any) =>
        i.normUnitPrice === i.unitPrice &&
        Math.abs(i.quantity * i.normUnitPrice - i.total) < 1e-6,
    ),
  );
  assert.ok(
    d.items.every((i: any) => JSON.parse(i.notes).ifcx.elements.length === 1),
  );
});
test("Planner exports native planning IFC with source windows and stable task identities", () => {
  const f = studioFile("planner", project);
  assert.match(f.contents, /ISO-10303-21/);
  assert.match(f.contents, /IFCAPPLICATION\([^;]*'0.2'[^;]*'OPS'\)/);
  assert.equal((f.contents.match(/=IFCTASK\(/g) || []).length, 22);
  assert.equal((f.contents.match(/OPS_ManualScheduling/g) || []).length, 22);
  assert.match(f.contents, /endExclusive/);
  assert.equal(f.contents, studioFile("planner", project).contents);
});
test("Pile Plan exports new source loads and explicitly synthetic complete matrix only", () => {
  const d = JSON.parse(studioFile("pile", project).contents);
  assert.equal(d.inputs.load_points.length, 36);
  const existing = d.metadata.external_references.filter(
    (r: any) => r.entity === "IfcPile",
  );
  assert.equal(existing.length, 35);
  assert.equal(new Set(existing.map((r: any) => r.global_id)).size, 35);
  for (const ref of existing) {
    const e = JSON.parse(ref.description);
    assert.equal(e.id, ref.global_id);
    assert.equal(e.status, "existing");
    assert.equal(e.design_load_kn, null);
    assert.equal(e.bearing_capacity_kn, null);
    assert.ok(Number.isFinite(e.x_mm) && Number.isFinite(e.y_mm));
  }
  assert.equal(d.inputs.cpts.length, 6);
  assert.deepEqual(
    d.inputs.cpts.map((c: any) => c.name),
    ["1", "2", "3", "4", "5", "6"],
  );
  assert.equal(d.inputs.bearing_capacities.length, 108);
  assert.equal(
    Object.keys(d.user_state.pile_plans[0].selected_piles).length,
    36,
  );
  assert.match(d.metadata.description, /fictief/);
  const missing = { ...project, nodes: { ...project.nodes } };
  delete missing.nodes["/ground/pile-plan-integration"];
  assert.throws(() => studioFile("pile", missing), /paalinvoer/);
});

test("English Studio files translate curated project and work-package titles without changing identities or numbers", async () => {
  const { setLanguagePreference } = await import("../src/i18n/language.ts");
  setLanguagePreference("nl", []);
  const baseline = JSON.parse(studioFile("calc", project).contents);
  setLanguagePreference("en", []);
  try {
    const cost = JSON.parse(studioFile("calc", project).contents);
    assert.equal(cost.schedule.projectName, "OpenAEC Reference School");
    assert.deepEqual(
      cost.items.map((i: any) => [i.id, i.quantity, i.total]),
      baseline.items.map((i: any) => [i.id, i.quantity, i.total]),
    );
    const planning = studioFile("planner", project).contents;
    assert.match(planning, /Ground floor/);
    assert.match(planning, /Foundation/);
    assert.doesNotMatch(planning, /Referentieschool|werkpakketten/);
    const taskNames = [
      ...planning.matchAll(/IFCTASK\('[^']*',\$,'([^']*)'/g),
    ].map((m) => m[1]);
    assert.equal(taskNames.length, 22);
    assert.ok(
      taskNames.every(
        (name) =>
          !/Fundering|Wanden|Installaties|Overige bouwdelen|Gevels en kozijnen|Draagconstructie|Daken|Vloeren en afwerking/.test(
            name,
          ),
      ),
    );
    assert.match(planning, /sourceName/);
    const pile = JSON.parse(studioFile("pile", project).contents);
    assert.match(pile.metadata.name, /Reference School/);
    assert.doesNotMatch(
      pile.metadata.description,
      /bronafgeleid|aangenomen|fictief/,
    );
    assert.match(pile.metadata.description, /source-derived/);
    assert.match(pile.import_log[0].warnings[1], /Fictitious pile costs/);

    assert.match(pile.user_state.pile_plans[0].name, /TEST capacities/);
    assert.match(pile.inputs.load_points[0].name, /pile/);
  } finally {
    setLanguagePreference("nl", []);
  }
});
