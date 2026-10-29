import { test } from "node:test";
import assert from "node:assert/strict";
import { StudioWorkspace } from "../src/studios/workspace";
test("native Studios are lazy, retained on hide, and reset only for a new project", () => {
  const w = new StudioWorkspace(),
    a = {},
    b = {};
  let created = 0,
    closed = 0;
  const create = () => ({
    ready: Promise.resolve(),
    close() {
      closed++;
    },
    exportFile: async () => "edited",
    updateTheme: () => {},
  });
  const s = w.get(a, "calc", () => {
    created++;
    return create();
  });
  assert.equal(
    w.get(a, "calc", () => {
      throw Error("reimport");
    }),
    s,
  );
  w.get(a, "planner", () => {
    created++;
    return create();
  });
  assert.equal(created, 2);
  assert.equal(closed, 0);
  w.get(b, "pile", create);
  assert.equal(closed, 2);
  w.reset();
  assert.equal(closed, 3);
});
test("failed initialization can be removed and retried without destroying other apps", () => {
  const w = new StudioWorkspace(),
    p = {};
  let closed = 0;
  const create = () => ({
    ready: Promise.resolve(),
    close() {
      closed++;
    },
    exportFile: async () => "native",
    updateTheme: () => {},
  });
  const a = w.get(p, "calc", create),
    b = w.get(p, "planner", create);
  w.forget("calc", a);
  assert.notEqual(w.get(p, "calc", create), a);
  assert.equal(w.get(p, "planner", create), b);
  assert.equal(closed, 1);
  w.reset();
});
