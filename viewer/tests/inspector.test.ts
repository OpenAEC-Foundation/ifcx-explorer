import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { inspect, parseFile, releaseUri } from "../src/inspect/document";
import { plan } from "../src/inspect/plan";

function sample(name: string, hash: string) {
  const bytes = readFileSync(
    new URL("../src/inspect/samples/" + name + ".ifcx", import.meta.url),
  );
  assert.equal(createHash("sha256").update(bytes).digest("hex"), hash);
  return parseFile(bytes.toString("utf8"));
}
const pin = JSON.parse(
  readFileSync(
    new URL("../../crates/ifcx-reference/schemas/studios.json", import.meta.url),
    "utf8",
  ),
);
const library = sample("openaec", pin.sha256);
const read = (
  data: unknown[],
  schemas = {},
  imports: unknown[] = [],
  header = {},
) =>
  inspect(
    parseFile(JSON.stringify({ header, imports, schemas, data })),
    library.schemas,
  );
test("the Studio selection matches this release and imports keep their scope", () => {
  assert.equal(pin.source, releaseUri);
  assert.equal(library.header.id, releaseUri);
  for (const [key, spec] of Object.entries(pin.schemas))
    assert.deepEqual(library.schemas[key], spec);
  const core = read([], {}, [{ uri: "ifc" }]);
  assert.equal(core.schemas.size, 13);
  assert.ok(core.schemas.has("bsi::ifc::class"));
  assert.ok(!core.schemas.has("bsi::ifc::prop::Height"));
  assert.equal(read([], {}, [{ uri: "usd" }]).schemas.size, 4);
});
test("ifcx-schema project opens without geometry and preserves the actual three relations", () => {
  const doc = sample(
    "voorbeeld",
    "c53e5d280a2b543ab14cc2966679ce31b5a68c750462b69c503a714b94b464b8",
  );
  const model = inspect(doc, library.schemas);
  assert.equal(model.nodes.size, 4);
  assert.equal(model.schemas.size, 146);
  assert.equal(model.mismatch, false);
  assert.deepEqual(model.issues, []);
  assert.equal(plan(model), undefined);
  assert.equal(model.edges.length, 3);
  assert.ok(
    model.edges.every((e) => e.from === "project" && e.kind === "children"),
  );
  const wall = model.nodes.get("wand-1")!;
  assert.equal(wall.kind, "IfcWall");
  const height = wall.rows.find((r) => r.key.endsWith("Height"))!;
  assert.deepEqual([height.type, height.value, height.unit], ["Real", 2.8, ""]);
  const volume = model.nodes
    .get("hoeveelheid-1")!
    .rows.find((r) => r.key === "openaec::quantity")!
    .fields.find((r) => r.key === "value")!;
  assert.deepEqual(
    [volume.value, volume.type, volume.unit],
    [2.1, "Real", "m3"],
  );
});
test("IFCCAD house keeps the model and paper layouts distinct and exposes release differences", () => {
  const doc = sample(
    "ifccad-huis",
    "1ff0bad75d58591615c52ee32e59daafa0b00fbbf4358ad9d6bf33cbcbdf2ba2",
  );
  const model = inspect(doc, library.schemas);
  assert.equal(model.nodes.size, 166);
  assert.equal(model.schemas.size, 70);
  assert.equal(model.issues.length, 9);
  assert.equal(
    model.issues.filter((i) => i.field.endsWith("color.rgb")).length,
    4,
  );
  assert.equal(model.issues.filter((i) => i.field.endsWith(".mode")).length, 2);
  assert.equal(
    model.issues.filter((i) => i.field.startsWith("ifccad::drawing.next"))
      .length,
    3,
  );
  const preview = plan(model)!;
  assert.deepEqual(
    [preview.count, preview.total, preview.unit],
    [91, 91, "mm"],
  );
  assert.match(preview.svg, /Living room/);
  assert.match(preview.svg, /rotate\(90\) scale\(0.9,-1\)/);
  assert.doesNotMatch(preview.svg, /data-path="\/cad\/d1\/e92"/);
  assert.ok(
    model.nodes
      .get("/cad/d1/block/1")!
      .incoming.some((e) => e.from === "/cad/d1/e37" && e.kind === "Reference"),
  );
});
test("new definitions drive nested arrays, units and navigable typed references", () => {
  const schemas = {
    "new::measure": {
      value: {
        dataType: "Object",
        objectRestrictions: {
          values: {
            size: { dataType: "Real", unit: "mm" },
            members: {
              dataType: "Array",
              arrayRestrictions: { value: { dataType: "Reference" } },
            },
            note: { dataType: "String", optional: true },
          },
        },
      },
    },
  };
  const model = read(
    [
      {
        path: "x",
        attributes: {
          "new::measure": { size: 40, members: ["y", "missing"] },
          "unknown::text": "y",
        },
        inherits: { base: "y" },
        children: { removed: null },
      },
      { path: "y" },
    ],
    schemas,
  );
  assert.equal(model.nodes.get("x")!.rows[0].fields[0].unit, "mm");
  assert.deepEqual(
    model.edges.map((e) => e.field),
    ["new::measure.members[0]", "new::measure.members[1]", "inherits.base"],
  );
  assert.equal(model.nodes.get("y")!.incoming.length, 2);
  assert.deepEqual(
    model.issues.map((i) => i.reason),
    ["target", "unknown"],
  );
  assert.equal(model.nodes.get("x")!.attrs["unknown::text"], "y");
  assert.equal(
    model.nodes.get("x")!.rows.find((r) => r.key === "children.removed")?.value,
    null,
  );
});
test("unavailable imports never silently select another version, inline conflicts are visible", () => {
  const other = releaseUri.replace("2026.52.0", "2025.10.0");
  const older = read(
    [],
    {},
    [{ uri: other }, { uri: "https://invalid.example/file" }],
    { openaecSchema: "2026.52.0" },
  );
  assert.equal(older.mismatch, true);
  assert.equal(older.unavailable.length, 2);
  assert.equal(older.schemas.size, 0);
  const local = read(
    [{ path: "p", attributes: { "openaec::label": 123 } }],
    { "openaec::label": { value: { dataType: "Integer" } } },
    [{ uri: releaseUri }],
  );
  assert.ok(local.conflicts.has("openaec::label"));
  assert.equal(local.sources.get("openaec::label"), "inline");
  assert.deepEqual(local.issues, []);
  assert.equal(inspect(library, {}).schemas.size, 146);
});
test("invalid inputs do not collapse entries into a misleading object", () => {
  assert.throws(() => parseFile("{}"), /format/);
  assert.throws(() => read([{}]), /node/);
  assert.throws(() => read([{ path: "x" }, { path: "x" }]), /duplicate/);
  assert.throws(() => read([{ path: "a", children: [] }]), /node/);
  assert.deepEqual(
    read([{ path: "x", attributes: { type: "1" } }], {
      type: { value: { dataType: "Real" } },
    }).issues.map((i) => i.reason),
    ["type"],
  );
});
