import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { studioFile } from "../viewer/src/studios/adapters.ts";
import { referenceLabel } from "../viewer/src/reference-label.ts";
import { setLanguagePreference } from "../viewer/src/i18n/language.ts";
const parser = await import("../viewer/generated/ifcx_wasm.js");
await parser.default({
  module_or_path: readFileSync(
    new URL("../viewer/generated/ifcx_wasm_bg.wasm", import.meta.url),
  ),
});
const model = JSON.parse(
  parser.load_project_zip(
    readFileSync(
      new URL("../viewer/public/reference-school.ifcx.zip", import.meta.url),
    ),
  ),
);
setLanguagePreference("en", []);
const file = studioFile("pile", model),
  input = JSON.parse(file.contents);
const core = await import(
  "../.studio-dev/blueprint-embedded-sources/pile/apps/pile-plan-studio/src/core/wasm/pile-plan-wasm/pile_plan_wasm.js"
);
await core.default({
  module_or_path: readFileSync(
    new URL(
      "../.studio-dev/blueprint-embedded-sources/pile/apps/pile-plan-studio/src/core/wasm/pile-plan-wasm/pile_plan_wasm_bg.wasm",
      import.meta.url,
    ),
  ),
});
const native = core.read_project_document({ contents: file.contents }).project;
assert.equal(input.schema_version, 5);
assert.equal(native.schema_version, 8);
assert.equal(native.inputs.load_points.length, 36);
assert.equal(native.inputs.cpts.length, 6);
assert.equal(native.inputs.bearing_capacities.length, 108);
const refs = native.metadata.external_references.filter(
  (ref: any) => ref.entity === "IfcPile",
);
assert.equal(refs.length, 35);
for (const ref of refs) {
  const p = JSON.parse(ref.description);
  assert.equal(p.status, "existing");
  assert.equal(p.design_load_kn, null);
  assert.equal(p.bearing_capacity_kn, null);
  assert.equal(p.id, ref.global_id);
}
const analysis = core.calculate_pile_option_analysis({
  load_points: native.inputs.load_points,
  cpts: native.inputs.cpts,
  bearing_capacities: native.inputs.bearing_capacities,
  global_settings: native.settings.global_cpt_selection,
  settings_by_load_point: native.settings.cpt_selection_by_load_point,
  manual_cpt_ids_by_load_point: native.user_state.manual_cpt_selections,
  include_cpt_frd_rows: false,
});
const entries = (value: any): [any, any][] =>
  value instanceof Map ? [...value.entries()] : Object.entries(value);
const options = new Map(
  entries(analysis.pile_options_by_load_point).map(([key, value]) => [
    Number(key),
    value,
  ]),
);
const selected = entries(native.user_state.pile_plans[0].selected_piles);
assert.equal(selected.length, 36);
for (const [id, item] of selected) {
  const chosen = options
    .get(Number(id))
    ?.find(
      (o: any) =>
        o.pile_size_mm === item.pile.pile_size_mm &&
        Math.round(o.pile_tip_level_m * 1000) ===
          item.pile.pile_tip_level_m_key,
    );
  assert.ok(chosen, `Selected option for ${id}`);
  assert.equal(
    chosen.technical_status,
    "valid",
    `Selected pile ${id} must remain valid`,
  );
}
const first =
  input.user_state.pile_plans[0].selected_piles["1"].external_references[0]
    .global_id;
const proof = {
  sourceVersion: "2026.45.3",
  sourceCommit: "70a7842c07ee272c179dc399d50941c8013a4ee1",
  inputSchema: input.schema_version,
  nativeSchema: native.schema_version,
  loads: 36,
  cpts: 6,
  capacities: 108,
  existingPiles: 35,
  validSelectedPiles: 36,
  existingEngineeringValues: "explicit null; excluded from load inputs",
  plannedModelId: first,
  plannedModelLabel: referenceLabel(model, model.nodes[first]),
  existingModelId: refs[0].global_id,
};
mkdirSync(".studio-dev/pile-blueprint-review", { recursive: true });
writeFileSync(
  ".studio-dev/pile-blueprint-review/core.json",
  JSON.stringify(proof, null, 2),
);
console.log(JSON.stringify(proof));
