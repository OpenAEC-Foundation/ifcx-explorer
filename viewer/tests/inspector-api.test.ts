import "./initialize-inspector";
import { test } from "node:test";
import assert from "node:assert/strict";
import { createInspector } from "../src/inspect/api";
import { composeLayers, parseFile, type Layer } from "../src/inspect/document";

function layer(data: unknown[], schemas = {}): Layer {
  const doc = parseFile(JSON.stringify({ header: {}, schemas, data }));
  return { doc, name: "sample.ifcx", bytes: 0, enabled: true };
}

test("headless commands expose contributions in layer order and cannot mutate the model", () => {
  const base = layer([
    { path: "window", inherits: { type: "T" } },
    { path: "T", attributes: { rating: { value: "R30" } } },
  ]);
  const update = layer([
    { path: "T", attributes: { rating: { value: "R60" } } },
  ]);
  const model = composeLayers([base, update], {});
  const { execute } = createInspector(model);
  const doc = execute("document.inspect", {});
  assert.equal(doc.contributions, 3);
  assert.equal(doc.objects, 2);
  assert.deepEqual(
    doc.layers.map((l) => l.layer),
    [0, 1],
  );
  const row = execute("object.inspect", { path: "window" });
  assert.deepEqual(row.attributes.rating, { value: "R60" });
  assert.equal(row.outgoing[0].to, "T");
  const history = execute("attribute.history", {
    path: "window",
    key: "rating",
  });
  assert.deepEqual(
    history.map((o) => [o.layer, o.index, o.path, o.via, o.current, o.value]),
    [
      [0, 1, "T", "T", false, { value: "R30" }],
      [1, 0, "T", "T", true, { value: "R60" }],
    ],
  );
  row.attributes.rating = "bad";
  row.outgoing[0].to = "bad";
  (history[1].value as { value: string }).value = "bad";
  assert.deepEqual(
    execute("object.inspect", { path: "window" }).attributes.rating,
    { value: "R60" },
  );
  assert.equal(
    execute("object.inspect", { path: "window" }).outgoing[0].to,
    "T",
  );
  const table = execute("table.read", { key: "rating" });
  assert.equal(table.rows[0].source?.via, "T");
  assert.equal(table.rows[0].source?.layer, 1);
  assert.deepEqual(table.rows[0].cells, [{ kind: "value", value: "R60" }]);
  const other = createInspector(
    composeLayers([base, { ...update, enabled: false }], {}),
  );
  assert.deepEqual(
    other.execute("table.read", { key: "rating" }).rows[0].cells,
    [{ kind: "value", value: "R30" }],
  );
});

test("tables follow schema order and keep extension fields, missing values, nulls and zeroes distinct", () => {
  const schema = {
    custom: {
      value: {
        dataType: "Object",
        objectRestrictions: {
          values: {
            width: { dataType: "Real", unit: "m" },
            note: { dataType: "String" },
            unused: { dataType: "String", optional: true },
          },
        },
      },
    },
  };
  const { execute } = createInspector(
    composeLayers(
      [
        layer(
          [
            {
              path: "a",
              attributes: {
                custom: { note: null, width: 0, extra: [1, 2] },
                flag: false,
              },
            },
            {
              path: "b",
              attributes: { custom: { note: "", extra: { nested: 1 } } },
            },
          ],
          schema,
        ),
      ],
      {},
    ),
  );
  assert.deepEqual(execute("table.list", {}), [
    { key: "custom", count: 2 },
    { key: "flag", count: 1 },
  ]);
  const view = execute("table.read", { key: "custom" });
  assert.deepEqual(
    view.columns.map((c) => c.name),
    ["width", "note", "extra"],
  );
  assert.deepEqual(view.columns[0], { name: "width", type: "Real", unit: "m" });
  assert.deepEqual(
    view.rows.map((r) => r.cells),
    [
      [
        { kind: "value", value: 0 },
        { kind: "value", value: null },
        { kind: "array", count: 2 },
      ],
      [
        { kind: "missing" },
        { kind: "value", value: "" },
        { kind: "object", count: 1 },
      ],
    ],
  );
  assert.deepEqual(execute("table.read", { key: "flag" }).rows[0].cells, [
    { kind: "value", value: false },
  ]);
  assert.deepEqual(JSON.parse(JSON.stringify(view)), view);
});

test("paging finds the selected path and serialized commands reject invalid requests", () => {
  const data = Array.from({ length: 105 }, (_, i) => ({
    path: "object-" + i,
    attributes: { x: i },
  }));
  const { execute } = createInspector(composeLayers([layer(data)], {}));
  assert.equal(execute("object.list", { focus: "object-103" }).page, 1);
  assert.equal(execute("object.list", { search: "OBJECT-103" }).total, 1);
  assert.equal(execute("table.read", { key: "x", page: 1 }).rows.length, 5);
  assert.throws(() => execute("object.inspect", { path: "absent" }), /path/);
  assert.throws(() => execute("object.list", { page: -1 }), /page/);
  assert.throws(
    () => execute("object.list", JSON.parse('{"unknown":true}')),
    /Allowed/,
  );
  assert.throws(
    () => execute(JSON.parse('"constructor"'), {}),
    /Unknown inspector command/,
  );
});

test("WASM reuses sources across reorder and preserves provenance and explicit nulls", () => {
  const base = layer([
    { path: "a", attributes: { number: 1 }, children: { gone: "b" } },
  ]);
  const override = layer([
    { path: "a", attributes: { number: 2 }, children: { gone: null } },
  ]);
  const model = composeLayers([base, override], {});
  const { execute } = createInspector(model);
  assert.equal(execute("object.inspect", { path: "a" }).attributes.number, 2);
  assert.deepEqual(
    execute("attribute.history", { path: "a", key: "number" }).map(
      (v) => v.value,
    ),
    [1, 2],
  );
  assert.equal(
    (model.nodes.get("a")!.raw.children as { gone: unknown }).gone,
    null,
  );
  assert.equal(
    composeLayers([override, base], {}).nodes.get("a")!.attrs.number,
    1,
  );
});
