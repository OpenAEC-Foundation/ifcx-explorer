import { test } from "node:test";
import assert from "node:assert/strict";
import {
  arrange,
  groups,
  retain,
  dock,
  dropZone,
  type View,
} from "../src/inspect/layout";

const tabs: View[] = [
  "view3d",
  "plan",
  "piles",
  "schedule",
  "budget",
  "graph",
  "table",
  "code",
];
test("presets keep each view exactly once and prioritize schedule next to the building", () => {
  const tree = arrange(tabs, "view3d", "four");
  assert.deepEqual(
    groups(tree).map((g) => g.active),
    ["view3d", "schedule", "plan", "budget"],
  );
  assert.deepEqual(
    groups(tree)
      .flatMap((g) => g.tabs)
      .sort(),
    [...tabs].sort(),
  );
  const reduced = retain(tree, new Set<View>(["view3d", "graph", "schedule"]))!;
  assert.deepEqual(
    groups(reduced).map((g) => g.active),
    ["view3d", "schedule"],
  );
  assert.equal(retain(reduced, new Set()), undefined);
});
test("tabs move across edges, merge, reorder, and never leave empty groups", () => {
  let tree = arrange(tabs, "view3d", "single");
  const first = groups(tree)[0];
  tree = dock(tree, "schedule", first, dropZone(0.95, 0.5));
  const second = groups(tree)[1];
  assert.equal(second.active, "schedule");
  tree = dock(tree, "plan", second, dropZone(0.5, 0.98));
  assert.deepEqual(
    groups(tree).map((g) => g.active),
    ["view3d", "schedule", "plan"],
  );
  tree = dock(tree, "schedule", first, "center", "graph");
  assert.deepEqual(first.tabs, [
    "view3d",
    "piles",
    "budget",
    "schedule",
    "graph",
    "table",
    "code",
  ]);
  tree = dock(tree, "code", first, "center", "view3d");
  assert.equal(first.tabs[0], "code");
  assert.equal(groups(tree).length, 2);
  assert.deepEqual(
    groups(tree)
      .flatMap((g) => g.tabs)
      .sort(),
    [...tabs].sort(),
  );
  assert.equal(dock(tree, "plan", groups(tree)[1], "left"), tree);
  assert.equal(dropZone(0.04, 0.5), "left");
  assert.equal(dropZone(0.5, 0.08), "top");
  assert.equal(dropZone(0.5, 0.5), "center");
});
