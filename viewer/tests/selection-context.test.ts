import { test } from "node:test";
import assert from "node:assert/strict";
import { renderSelectionContext } from "../src/selection-context.ts";
import { setLanguagePreference } from "../src/i18n";

const fixture = (): any => ({
  manifest: { projectId: "test" },
  documents: [],
  warnings: [],
  links: [
    { source: "/cost/1", target: "/elements/beam", relation: "costs" },
    { source: "/q/1", target: "/elements/beam", relation: "quantifies" },
  ],
  nodes: {
    "/project": {
      path: "/project",
      attributes: { "openaec::label": "OpenAEC Referentieschool" },
    },
    "/elements/beam": {
      path: "/elements/beam",
      attributes: {
        "openaec::label": "Original model beam",
        "openaec::reference::elementRole": "component",
      },
    },
    "/source": {
      path: "/source",
      attributes: {
        "openaec::structuralSourceReport": {
          kind: "foundation-group",
          modelRefs: ["/elements/beam"],
          payload: { group: { beamNumber: 1 } },
        },
      },
    },
    "/q/1": {
      path: "/q/1",
      attributes: { "openaec::quantity": { value: 2.1624, unit: "m³" } },
    },
    "/cost/1": {
      path: "/cost/1",
      attributes: {
        "openaec::cost": { quantity: "/q/1", rate: 450, total: 973.08 },
      },
    },
    "/planning/work-8": {
      path: "/planning/work-8",
      attributes: {
        "openaec::label": "ground · Fundering",
        "openaec::activity": {},
      },
    },
    "/cad/d8": {
      path: "/cad/d8",
      attributes: {
        "openaec::label": "Constructieve plattegronden · CP-21 · Demo",
      },
    },
  },
});

test("linked cost context is an explicit source snapshot with exact readable values", () => {
  setLanguagePreference("en", []);
  const p = fixture(),
    before = JSON.stringify(p);
  const html = renderSelectionContext(p, {
    object: "/elements/beam",
    records: ["/cost/1"],
    kind: "calc",
  });
  assert.match(html, /Foundation beam 1/);
  assert.match(html, /IFCX reference/);
  assert.match(html, /2\.1624/);
  assert.match(html, /450\.00/);
  assert.match(html, /973\.08/);
  assert.doesNotMatch(html, /live sync|Original model beam/);
  assert.equal(JSON.stringify(p), before);
});
test("linked planning and CAD contexts retain one building identity with translated target names", () => {
  const p = fixture();
  setLanguagePreference("en", []);
  assert.match(
    renderSelectionContext(p, {
      object: "/elements/beam",
      records: ["/planning/work-8"],
      kind: "planner",
    }),
    /Foundation beam 1[\s\S]*Ground floor · Foundation/,
  );
  assert.match(
    renderSelectionContext(p, {
      object: "/elements/beam",
      records: ["/cad/d8"],
      kind: "drawing",
    }),
    /Foundation beam 1[\s\S]*Structural plans · CP-21/,
  );
  setLanguagePreference("nl", []);
  assert.match(
    renderSelectionContext(p, {
      object: "/elements/beam",
      records: ["/cost/1"],
      kind: "calc",
    }),
    /Funderingsbalk 1/,
  );
});
test("missing identities do not invent a link; hostile project labels are escaped", () => {
  const p = fixture();
  setLanguagePreference("en", []);
  assert.equal(
    renderSelectionContext(p, {
      object: "/missing",
      records: [],
      kind: "calc",
    }),
    "",
  );
  p.nodes["/elements/plain"] = {
    path: "/elements/plain",
    attributes: { "openaec::label": "<img src=x onerror=alert(1)>" },
  };
  const html = renderSelectionContext(p, {
    object: "/elements/plain",
    records: [],
    kind: "drawing",
  });
  assert.match(html, /&lt;img/);
  assert.doesNotMatch(html, /<img/);
  setLanguagePreference("nl", []);
});
