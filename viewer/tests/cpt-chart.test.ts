import test from "node:test";
import assert from "node:assert/strict";
import { cptChart } from "../src/cpt-chart.ts";

const coordinates = (samples: number[][]) =>
  cptChart(samples).points.split(" ").map((pair) => pair.split(",").map(Number));

test("depth runs down over the whole chart, whichever sign the file gives it", () => {
  const down = [[0.02, 0, 0.01], [5, 11, 0.02], [20, 22, 0.05]];
  // As the soundings of the reference school have it.
  const negative = down.map(([depth, ...rest]) => [-depth, ...rest]);
  assert.deepEqual(cptChart(negative), cptChart(down));
  assert.equal(cptChart(negative).maxDepth, 20);
  assert.deepEqual(coordinates(negative).slice(1), [[320, 85], [600, 250]]);
});
test("a sample just above ground level does not turn the profile over", () => {
  const [above, , last] = coordinates([[0.1, 0, 0], [-5, 1, 0], [-10, 2, 0]]);
  assert.ok(above[1] < 30);
  assert.equal(last[1], 250);
});
test("a profile without any depth or resistance still gives finite coordinates", () => {
  assert.deepEqual(coordinates([[0, 0, 0]]), [[40, 30]]);
});
