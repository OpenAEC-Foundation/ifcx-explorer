import assert from "node:assert/strict";
import { test } from "node:test";
import { Box3, Vector3 } from "three";
import { createModelGrid } from "../src/scene.ts";

test("the grid surrounds a model offset from the origin in its original coordinates", () => {
  const bounds = new Box3(new Vector3(1210, 310, -4), new Vector3(1310, 370, 15));
  const original = bounds.clone();
  const grid = createModelGrid(bounds, "#eaeaea", "#7f7f84");
  const gridBounds = new Box3().setFromObject(grid);

  assert(bounds.equals(original));
  assert.equal(grid.position.x, 1260);
  assert.equal(grid.position.y, 340);
  assert.equal(grid.position.z, -0.06);
  assert(gridBounds.min.x < bounds.min.x && gridBounds.max.x > bounds.max.x);
  assert(gridBounds.min.y < bounds.min.y && gridBounds.max.y > bounds.max.y);
});

test("the grid remains finite before a model loads and limits density for large models", () => {
  const empty = createModelGrid(new Box3(), "#eaeaea", "#7f7f84");
  assert(empty.position.toArray().every(Number.isFinite));

  const bounds = new Box3(new Vector3(-2500, -800, 0), new Vector3(1500, 1000, 30));
  const grid = createModelGrid(bounds, "#eaeaea", "#7f7f84");
  const gridBounds = new Box3().setFromObject(grid);
  assert(gridBounds.min.x < bounds.min.x && gridBounds.max.x > bounds.max.x);
  assert(grid.geometry.getAttribute("position").count < 440);
});
