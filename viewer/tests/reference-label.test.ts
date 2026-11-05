import { test } from "node:test";
import assert from "node:assert/strict";
import { referenceLabel } from "../src/reference-label.ts";
import { setLanguagePreference } from "../src/i18n/language.ts";
test("reviewed foundation aliases preserve source identities and translate without mutation", () => {
  const node: any = {
    path: "/elements/beam",
    attributes: {
      "openaec::element": {},
      "openaec::label": "Original source name",
    },
  };
  const p: any = {
    nodes: {
      [node.path]: node,
      "/report": {
        path: "/report",
        attributes: {
          "openaec::structuralSourceReport": {
            kind: "foundation-group",
            modelRefs: [node.path],
            payload: { group: { beamNumber: 1 } },
          },
        },
      },
    },
    warnings: [],
  };
  setLanguagePreference("nl", []);
  assert.equal(referenceLabel(p, node), "Funderingsbalk 1");
  setLanguagePreference("en", []);
  assert.equal(referenceLabel(p, node), "Foundation beam 1");
  assert.equal(node.attributes["openaec::label"], "Original source name");
  const stale = {
    ...p,
    warnings: [{ code: "STALE_DERIVATION", node: "/report" }],
  };
  assert.equal(referenceLabel(stale, node), "Original source name");
  setLanguagePreference("nl", []);
});
