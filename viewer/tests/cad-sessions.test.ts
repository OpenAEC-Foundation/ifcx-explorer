import { test } from "node:test";
import assert from "node:assert/strict";
import { CadSessionPool } from "../src/cad-sessions.ts";
import { validateCadMappings } from "../src/cad-state.ts";
test("independent CAD sessions retain edits/layout while inactive and fence late selections", () => {
  const pool = new CadSessionPool<any>(),
    made: string[] = [];
  const create = (key: string) => () => {
    made.push(key);
    return {
      frame: { hidden: true, remove() {} },
      session: { setVisible() {}, close() {} },
      controller: { invalidate() {} },
      edited: "",
      layout: "Model",
    };
  };
  const ground = pool.get("ground", create("ground"));
  ground.edited = "user revision";
  ground.layout = "BG-01";
  pool.show("ground");
  pool.ready("ground");
  assert.ok(pool.accepts("ground"));
  const piles = pool.get("piles", create("piles"));
  pool.show("piles");
  assert.equal(pool.accepts("ground"), false);
  assert.equal(pool.accepts("piles"), false);
  pool.ready("ground");
  assert.equal(pool.accepts("piles"), false);
  pool.ready("piles");
  assert.ok(pool.accepts("piles"));
  assert.equal(ground.frame.hidden, true);
  pool.show("ground");
  pool.ready("ground");
  assert.equal(pool.get("ground", create("duplicate")), ground);
  assert.equal(ground.edited, "user revision");
  assert.equal(ground.layout, "BG-01");
  assert.deepEqual(made, ["ground", "piles"]);
  pool.hide();
  assert.equal(pool.accepts("ground"), false);
  assert.equal(piles.frame.hidden, true);
});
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
