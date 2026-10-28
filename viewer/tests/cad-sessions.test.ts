import { test } from "node:test";
import assert from "node:assert/strict";
import { validateCadMappings } from "../src/cad-state.ts";
test("paper mapping is accepted only for a layout declared on the same drawing", () => {
  const p: any = {
    nodes: {
      "/cad/d7/e1": {
        attributes: { "ifccad::entity": {}, "openaec::drawingRef": "/cad/d7" },
      },
      "/cad/d7/layout/2": {
        attributes: { "ifccad::layout": { name: "PP-21", kind: "Paper" } },
      },
      "/cad/d8/layout/2": {
        attributes: { "ifccad::layout": { name: "CP-21", kind: "Paper" } },
      },
    },
  };
  const map = [{ entity: "/cad/d7/e1", handle: "1", layout: "PP-21" }];
  assert.doesNotThrow(() => validateCadMappings(map, p, "/cad/d7"));
  assert.throws(() =>
    validateCadMappings([{ ...map[0], layout: "CP-21" }], p, "/cad/d7"),
  );
  assert.throws(() =>
    validateCadMappings([{ ...map[0], entity: "/cad/d8/e1" }], p, "/cad/d7"),
  );
});
