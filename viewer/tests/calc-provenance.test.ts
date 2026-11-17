import { test } from "node:test";
import assert from "node:assert/strict";
import { studioFile } from "../src/studios/adapters.ts";
import { setLanguagePreference } from "../src/i18n/language.ts";
import type { Project } from "../src/project.ts";

const project: Project = {
  manifest: { projectId: "reference-school" }, documents: [], warnings: [],
  nodes: {
    "/project": { path: "/project", attributes: { "openaec::project": { name: "Referentieschool" } } },
    "/elements/beam": { path: "/elements/beam", attributes: { "openaec::label": "Funderingsbalk 1", "openaec::reference::elementRole": "component" } },
    "/reports/foundation": { path: "/reports/foundation", attributes: { "openaec::structuralSourceReport": { kind: "foundation-group", modelRefs: ["/elements/beam"], payload: { group: { beamNumber: 1 } } } } },
    "/quantity/beam": { path: "/quantity/beam", attributes: { "openaec::quantity": { value: 2.1624, unit: "m³", formula: "length × width × height" } } },
    "/cost/beam": { path: "/cost/beam", attributes: { "openaec::estimate": { quantity: "/quantity/beam", rate: 450, total: 973.08 } } },
  },
  links: [{ source: "/cost/beam", target: "/elements/beam", relation: "estimates" }],
};

test("Calc preserves the imported IFCX quantity snapshot and exact costs without creating a live source link", () => {
  setLanguagePreference("en", []);
  try {
    const data = JSON.parse(studioFile("calc", project).contents), item = data.items[0];
    assert.equal(data.version, "2.3.0");
    assert.equal(item.quantity, 2.1624);
    assert.ok(Math.abs(item.normUnitPrice - 450) < 1e-10);
    assert.equal(item.total, 973.08);
    assert.equal(item.quantityLink, undefined);
    assert.deepEqual(item.quantityOrigin, {
      source: "ifcx", label: "Foundation beam 1", value: 2.1624, unit: "m³",
      sources: [{ id: "/quantity/beam", name: "IFCX reference project", quantityKey: "openaec::quantity.value" }],
      formula: "",
    });
    const metadata = JSON.parse(item.notes);
    assert.deepEqual(metadata.ifcx.elements, ["/elements/beam"]);
    assert.equal(metadata.sourceRate, 450);
    assert.equal(metadata.sourceQuantityFormula, "length × width × height");
    assert.match(metadata.summary, /synthetic rates/);
  } finally { setLanguagePreference("nl", []); }
});
