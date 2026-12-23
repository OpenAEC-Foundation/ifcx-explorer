import "./initialize-inspector";
import { test } from "node:test";
import assert from "node:assert/strict";
import { composeLayers, parseFile } from "../src/inspect/document";
import { workData } from "../src/inspect/work";

const layer = (items: Record<string, unknown>, enabled = true) => {
  const raw = {
    header: { ifcxVersion: "ifcx_alpha" },
    imports: [],
    schemas: {},
    data: Object.entries(items).map(([path, attributes]) => ({
      path,
      attributes,
    })),
  };
  const text = JSON.stringify(raw);
  return {
    doc: parseFile(text),
    enabled,
    bytes: text.length,
    name: "work.ifcx",
  };
};
const work = "openaec::work::reference";
const activity = "openaec::planning::activity";
const estimate = "openaec::cost::estimateItem";
const job = { [work]: [{ work: "job" }] };
const item = {
  ...job,
  [estimate]: {
    currency: "EUR",
    quantity: "q",
    rate: 0.1,
    total: 0.3,
    status: "example",
  },
  "openaec::calc::price": { total: 0.3 },
};
test("shared work connects tasks and priced items without counting a Calc price twice", () => {
  const data = workData(
    composeLayers(
      [
        layer({
          job: { "openaec::work": { name: "Piles", elements: ["a", "b"] } },
          a: {},
          b: {},
          q: { "openaec::quantity": { value: 3, unit: "m", element: "a" } },
          first: {
            ...job,
            [activity]: {
              name: "All",
              start: "2027-03-28",
              endExclusive: "2027-03-29",
            },
          },
          second: {
            [work]: [{ work: "job", elements: ["a"] }],
            [activity]: {
              name: "Part",
              start: "2027-03-29T08:00",
              endExclusive: "2027-03-29T16:30",
            },
          },
          item,
          resource: { "openaec::calc::price": { total: 42 } },
        }),
      ],
      {},
    ),
  );
  assert.equal(data.tasks.length, 2);
  assert.deepEqual([...data.tasks[0].elements], ["a", "b"]);
  assert.deepEqual([...data.tasks[1].elements], ["a"]);
  assert.equal(data.end - data.start, 2 * 86400000);
  assert.equal(data.groups[0].name, "Piles");
  assert.equal(data.groups[0].lines[0].element, "a");
  assert.equal(data.groups[0].lines[0].value, 3);
  assert.equal(data.count, 1);
  assert.equal(data.totals.get("EUR"), 30);
});
test("use composed totals, keep currencies separate and ignore disabled layers", () => {
  const data = workData(
    composeLayers(
      [
        layer({
          item,
          other: { [estimate]: { total: 5, currency: "USD" } },
          bad: {
            [activity]: { start: "2027-02-31", endExclusive: "2027-03-01" },
          },
        }),
        layer({ item: { [estimate]: { ...item[estimate], total: 0.4 } } }),
        layer({ disabled: item }, false),
      ],
      {},
    ),
  );
  assert.equal(data.totals.get("EUR"), 40);
  assert.equal(data.totals.get("USD"), 500);
  assert.equal(data.count, 2);
  assert.equal(data.tasks[0].range, undefined);
  assert.equal(workData(composeLayers([layer({ item }, false)], {})).count, 0);
});
