import "./initialize-inspector";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import {
  collectSchemas,
  composeLayers,
  layerVersion,
  inspect,
  parseFile,
  release,
  releaseUri,
  schemaUri,
  type Layer,
} from "../src/inspect/document";
import { fetchRelease, loadSchemas } from "../src/inspect/releases";
import { plan } from "../src/inspect/plan";
import { neighbours } from "../src/inspect/relations";
import { compareDefinitions } from "../src/inspect/catalog";

function sample(name: string, hash: string) {
  const bytes = readFileSync(
    new URL("../src/inspect/samples/" + name + ".ifcx", import.meta.url),
  );
  assert.equal(createHash("sha256").update(bytes).digest("hex"), hash);
  return parseFile(bytes.toString("utf8"));
}
const pin = JSON.parse(
  readFileSync(
    new URL(
      "../../crates/ifcx-reference/schemas/studios.json",
      import.meta.url,
    ),
    "utf8",
  ),
);
const latest = "2026.52.1";
const hashes: Record<string, string> = {
  [release]: "53bc7e9073ae921000862eed7301c278ace20c43e7fca383acf816b5f366e857",
  [latest]: "9c1f337eaa3dfaa0621e9ce5f8918d51358d6235f64a1cbfb1934be0889fb6f5",
};
const library = sample("openaec", hashes[release]);
const shared = sample("openaec-" + latest, hashes[latest]);
const libraries = { [release]: library.schemas };
const available: Record<string, Record<string, unknown>> = {
  ...libraries,
  [latest]: shared.schemas,
};
const read = (
  data: unknown[],
  schemas = {},
  imports: unknown[] = [],
  header = {},
) =>
  inspect(
    parseFile(JSON.stringify({ header, imports, schemas, data })),
    libraries,
  );
test("the Studio selection matches its pinned release and imports keep their scope", () => {
  assert.equal(pin.source, schemaUri(pin.version));
  assert.ok(available[pin.version]);
  assert.equal(pin.sha256, hashes[pin.version]);
  assert.equal(library.header.id, releaseUri);
  for (const [key, spec] of Object.entries(pin.schemas))
    assert.deepEqual(available[pin.version][key], spec);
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
  const model = inspect(doc, libraries);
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
  const model = inspect(doc, libraries);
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
function usingSchema(uri: string, header = {}, name = "file.ifcx"): Layer {
  const doc = parseFile(
    JSON.stringify({ header, imports: [{ uri }], data: [] }),
  );
  return { name, doc, enabled: true, bytes: 0 };
}

test("OpenAEC imports choose the exact version, with header fallback only for older projects", () => {
  assert.equal(shared.header.id, schemaUri(latest));
  const project = usingSchema(schemaUri(latest), { openaecSchema: release });
  const m = composeLayers([project], available);
  assert.equal(m.mismatch, true);
  assert.equal(m.version, latest);
  assert.equal(m.schemas.size, 327);
  assert.equal(m.schemaVersions.get("openaec::foundation::pile"), latest);
  assert.deepEqual(m.unavailable, []);
  const legacy = layer("legacy", [], {}, { openaecSchema: latest });
  assert.equal(composeLayers([legacy], available).schemas.size, 327);
  const missing = composeLayers([project], libraries);
  assert.equal(missing.schemas.size, 0);
  assert.deepEqual(missing.unavailable, [schemaUri(latest)]);
  const provided = composeLayers([project, { ...legacy, doc: shared }], {});
  assert.deepEqual(provided.unavailable, []);
  assert.equal(provided.inlineLayers.get("openaec::foundation::pile"), 1);
  assert.equal(composeLayers([layer("plain", [])], available).schemas.size, 0);
});

test("reordering and disabling imported schemas recomputes the source of each definition", () => {
  const a = usingSchema(releaseUri),
    b = usingSchema(schemaUri(latest));
  const name = "bsi::ifc::class";
  const merged = composeLayers([a, b], available);
  assert.equal(merged.mismatch, true);
  assert.equal(merged.schemaVersions.get(name), latest);
  const reversed = composeLayers([a, b, a], available);
  assert.equal(reversed.schemaVersions.get(name), release);
  assert.equal(
    reversed.schemaVersions.get("openaec::foundation::pile"),
    latest,
  );
  const disabled = composeLayers([a, { ...b, enabled: false }], available);
  assert.equal(disabled.schemas.size, 146);
  assert.equal(disabled.mismatch, false);
  const withLocal = composeLayers(
    [b, layer("local", [], { [name]: { value: { dataType: "String" } } })],
    available,
  );
  assert.equal(withLocal.schemaVersions.has(name), false);
  assert.equal(withLocal.inlineLayers.get(name), 1);
  assert.ok(withLocal.conflicts.has(name));
});

test("a layer catalog isolates each release, even with duplicate names and disabled layers", () => {
  const first = usingSchema(releaseUri, { openaecSchema: latest });
  const second = usingSchema(schemaUri(latest));
  second.enabled = false;
  const layers = [first, second, layer("file.ifcx", [], { "custom::key": {} })];
  assert.deepEqual(layerVersion(first.doc), {
    source: "imports",
    versions: [release],
    mismatch: true,
  });
  assert.equal(
    layerVersion(layer("", [], {}, { openaecSchema: latest }).doc).source,
    "header",
  );
  assert.equal(layerVersion(shared).source, "schema");
  const a = collectSchemas(layers, available, 0),
    b = collectSchemas(layers, available, 1);
  assert.equal(a.schemas.size, 146);
  assert.equal(b.schemas.size, 327);
  assert.equal(b.mismatch, false);
  const changes = compareDefinitions(a.schemas, b.schemas);
  assert.equal(changes.get("openaec::planning::activity"), "changed");
  assert.equal(changes.get("openaec::pile"), "left");
  assert.equal(changes.get("openaec::foundation::pile"), "right");
  assert.equal(changes.has("bsi::ifc::class"), false);
  assert.equal(collectSchemas(layers, available).schemas.size, 147);
  assert.equal(second.enabled, false);
  const both = collectSchemas([first, { ...second, enabled: true }], available);
  assert.ok(both.releaseDifferences.has("openaec::planning::activity"));
  assert.equal(both.conflicts.size, 0);
});

test("only matched schema documents and the layer's own definitions are available in isolation", () => {
  const project = usingSchema(schemaUri(latest));
  const local = { value: { dataType: "String" } };
  project.doc.schemas["openaec::planning::activity"] = local;
  const supplied = { ...project, doc: shared };
  const layers = [usingSchema(releaseUri), project, supplied];
  const view = collectSchemas(layers, libraries, 1);
  assert.deepEqual(view.unavailable, []);
  assert.equal(view.inlineLayers.get("openaec::foundation::pile"), 2);
  assert.equal(view.inlineLayers.get("openaec::planning::activity"), 1);
  assert.ok(view.conflicts.has("openaec::planning::activity"));
  assert.equal(view.schemas.get("openaec::planning::activity"), local);
  supplied.enabled = false;
  const missing = collectSchemas(layers, libraries, 1);
  assert.equal(missing.schemas.size, 1);
  assert.deepEqual(missing.unavailable, [schemaUri(latest)]);
  assert.equal(
    compareDefinitions(
      new Map([["x", { a: 1, b: 2 }]]),
      new Map([["x", { b: 2, a: 1 }]]),
    ).size,
    0,
  );
});

test("a new release uses only tagged OpenAEC sources and the exact published digest", async (t) => {
  const version = "2027.2.0";
  const uri = schemaUri(version);
  const header = { id: uri, dataVersion: version, openaecSchema: version };
  const doc = {
    header,
    schemas: { x: { value: { dataType: "Real" } } },
    data: [],
    imports: [],
  };
  const digest =
    "sha256:" +
    createHash("sha256")
      .update(JSON.stringify(doc) + "\n")
      .digest("hex");
  let tampered = true;
  const calls: string[] = [];
  t.mock.method(
    globalThis,
    "fetch",
    async (address: string, init: RequestInit) => {
      calls.push(address);
      assert.equal(init.redirect, "error");
      assert.equal(init.credentials, "omit");
      assert.equal(init.referrerPolicy, "no-referrer");
      if (address.startsWith("https://api.github.com/"))
        return Response.json({
          tag_name: "v" + version,
          assets: [{ name: "openaec.ifcx", digest, browser_download_url: uri }],
        });
      return Response.json({
        ...doc,
        header: {
          id: "development",
          dataVersion: "development",
          openaecSchema: "development",
        },
        schemas: tampered ? { x: {} } : doc.schemas,
      });
    },
  );
  const malicious = [
    uri + "?q=1",
    uri + "#extra",
    uri.replace("github.com", "github.com.invalid"),
    schemaUri("../../bad"),
    "file:///private",
  ];
  assert.deepEqual(await loadSchemas(malicious.map((u) => usingSchema(u))), {});
  assert.equal(calls.length, 0);
  await assert.rejects(fetchRelease(version), /digest/);
  assert.deepEqual(calls, [
    "https://api.github.com/repos/OpenAEC-Foundation/ifcx-schema/releases/tags/v2027.2.0",
    "https://raw.githubusercontent.com/OpenAEC-Foundation/ifcx-schema/v2027.2.0/schemas/openaec.ifcx",
  ]);
  const project = usingSchema(uri);
  assert.deepEqual(await loadSchemas([project]), {});
  tampered = false;
  assert.deepEqual(await loadSchemas([project, project]), {
    [version]: doc.schemas,
  });
  assert.deepEqual(await loadSchemas([project]), { [version]: doc.schemas });
  assert.equal(calls.length, 6);
});

test("interleaved contributions form one object with the original data positions", () => {
  const data = [
    { path: "wall", children: { Body: "body" } },
    { path: "body" },
    {
      path: "wall",
      attributes: { "bsi::ifc::class": { code: "IfcWall", uri: "wall" } },
    },
    { path: "wall", inherits: { material: "concrete" } },
    { path: "concrete" },
    { path: "wall", attributes: { "bsi::ifc::prop::Height": 3 } },
  ];
  const model = read(data, {}, [
    {
      uri: "https://ifcx.dev/@standards.buildingsmart.org/ifc/core/ifc@v5a.ifcx",
    },
    {
      uri: "https://ifcx.dev/@standards.buildingsmart.org/ifc/core/prop@v5a.ifcx",
    },
    { uri: "https://ifcx.dev/@openusd.org/usd@v1.ifcx" },
  ]);
  assert.equal(model.nodes.size, 3);
  assert.deepEqual(model.doc.data, data);
  assert.deepEqual(model.unavailable, []);
  assert.deepEqual(model.issues, []);
  const wall = model.nodes.get("wall")!;
  assert.equal(wall.kind, "IfcWall");
  assert.deepEqual(wall.indices, [0, 2, 3, 5]);
  assert.equal(wall.attrs["bsi::ifc::prop::Height"], 3);
  assert.deepEqual(
    wall.outgoing.map((e) => e.to),
    ["body", "concrete"],
  );
  assert.equal(model.nodes.get("body")!.title, "Body");
});
test("last key wins before checking types and building reverse references", () => {
  const data = [
    {
      path: "a",
      children: { old: "b", keep: "b" },
      inherits: { base: "b", remove: "missing" },
      attributes: { ref: "missing", extra: { a: 1, b: 2 }, amount: "bad" },
    },
    { path: "b" },
    {
      path: "a",
      children: { old: null },
      inherits: { base: "c", remove: null },
      attributes: { ref: "c", extra: { b: 0 }, amount: 0 },
    },
    { path: "c" },
  ];
  const model = read(data, {
    ref: { value: { dataType: "Reference" } },
    extra: { value: { dataType: "Object" } },
    amount: { value: { dataType: "Real" } },
  });
  assert.deepEqual(model.doc.data, data);
  assert.deepEqual(model.issues, []);
  assert.deepEqual(model.nodes.get("a")!.attrs.extra, { b: 0 });
  assert.equal(model.nodes.get("a")!.attrs.amount, 0);
  assert.deepEqual(
    model.nodes.get("b")!.incoming.map((e) => e.field),
    ["children.keep"],
  );
  assert.deepEqual(
    model.nodes.get("c")!.incoming.map((e) => e.field),
    ["ref", "inherits.base"],
  );
  assert.equal(
    model.nodes.get("a")!.rows.find((r) => r.key === "inherits.remove")!.value,
    null,
  );
});
function layer(
  name: string,
  data: unknown[],
  schemas = {},
  header = {},
): Layer {
  const text = JSON.stringify({ header, schemas, data });
  return {
    name,
    doc: parseFile(text),
    enabled: true,
    bytes: Buffer.byteLength(text),
  };
}

test("CAD titles use names, text or type-specific numbers independently of UUID slots and pages", () => {
  const line = {
    "ifccad::entity::layer": "a",
    "ifccad::geom::lineSegment": {},
  };
  const model = read([
    {
      path: "model",
      children: {
        "bf17d1ec-9587-81f9-8aa2-ded862276b9a": "l1",
        "0": "l2",
        Detail: "l3",
        "3": "l1",
      },
    },
    { path: "a", attributes: { "ifccad::layer::visible": true } },
    { path: "b", attributes: { "ifccad::layer": { name: "Walls" } } },
    { path: "l1", attributes: line },
    { path: "l2", attributes: line },
    { path: "l3", attributes: line },
    {
      path: "note",
      attributes: {
        "ifccad::text::content": [{ text: "Door" }, { text: " 12" }],
      },
    },
    { path: "custom", attributes: { ...line, "openaec::label": "Datum" } },
    {
      path: "/cad/d1/e8",
      attributes: { "ifccad::entity": {}, "ifccad::geom::circle": {} },
    },
  ]);
  const title = (id: string) => model.nodes.get(id)?.title;
  assert.equal(title("a"), "Layer 1");
  assert.equal(title("b"), "Walls");
  assert.equal(title("l1"), "Line 1");
  assert.equal(title("l2"), "Line 2");
  assert.equal(title("l3"), "Detail");
  assert.equal(title("note"), "Door 12");
  assert.equal(title("custom"), "Datum");
  assert.equal(title("/cad/d1/e8"), "Circle 1");
  const node = model.nodes.get("l1")!;
  assert.equal(neighbours(node, "incoming")[0].fields.length, 2);
  assert.deepEqual(neighbours(node, "outgoing"), []);
});

test("layer order controls the winner and preserves file-local source positions, also with duplicate filenames", () => {
  const base = layer(
    "wall.ifcx",
    [
      { path: "context" },
      {
        path: "wall",
        attributes: { height: 3, style: { old: true, color: "red" } },
      },
      { path: "wall", attributes: { height: 4 } },
    ],
    {
      height: { value: { dataType: "Real" } },
      style: { value: { dataType: "Object" } },
    },
  );
  const revision = layer("wall.ifcx", [
    { path: "wall", attributes: { style: { color: "blue" } } },
  ]);
  const model = composeLayers([base, revision], {});
  const wall = model.nodes.get("wall")!;
  assert.deepEqual(model.issues, []);
  assert.deepEqual(wall.attrs.style, { color: "blue" });
  assert.equal(wall.attrs.height, 4);
  const history = wall.rows.map((r) =>
    r.origins!.map((o) => {
      const e = model.entries[o.entry];
      return [e.layer, e.index, o.value];
    }),
  );
  assert.deepEqual(history, [
    [
      [0, 1, 3],
      [0, 2, 4],
    ],
    [
      [0, 1, { old: true, color: "red" }],
      [1, 0, { color: "blue" }],
    ],
  ]);
  for (const layers of [
    [revision, base],
    [base, { ...revision, enabled: false }],
  ]) {
    const changed = composeLayers(layers, {});
    assert.deepEqual(changed.nodes.get("wall")!.attrs.style, {
      old: true,
      color: "red",
    });
  }
  assert.equal(base.doc.data.length, 3);
  assert.deepEqual(base.doc.data[1].attributes, {
    height: 3,
    style: { old: true, color: "red" },
  });
});

test("typed references, children and inherits resolve across active layers after null overrides", () => {
  const base = layer(
    "base.ifcx",
    [
      {
        path: "wall",
        attributes: { ref: "external" },
        children: { part: "external" },
        inherits: { type: "old" },
      },
    ],
    { ref: { value: { dataType: "Reference" } } },
  );
  const overlay = layer("overlay.ifcx", [
    { path: "external" },
    { path: "wall", children: { part: null }, inherits: { type: "external" } },
  ]);
  const model = composeLayers([base, overlay], {});
  const wall = model.nodes.get("wall")!;
  assert.deepEqual(model.issues, []);
  assert.deepEqual(
    model.nodes.get("external")!.incoming.map((e) => e.field),
    ["ref", "inherits.type"],
  );
  assert.deepEqual(wall.rows.find((r) => r.key === "children.part")!.origins, [
    { entry: 0, value: "external" },
    { entry: 2, value: null },
  ]);
  const reduced = composeLayers([base, { ...overlay, enabled: false }], {});
  assert.equal(reduced.nodes.size, 1);
  assert.deepEqual(
    reduced.issues.map((i) => i.reason),
    ["target", "target", "target"],
  );
});

test("inherits resolves chains after layer composition and keeps the original field sources", () => {
  const base = layer("base.ifccad", [
    {
      path: "window",
      inherits: { type: "type" },
      attributes: { style: { own: true } },
      children: { frame: null },
    },
    {
      path: "type",
      inherits: { base: "generic" },
      attributes: { height: 1.2 },
    },
    {
      path: "generic",
      attributes: { height: 1, style: { old: true } },
      children: { frame: "frame", glass: "glass" },
    },
    { path: "frame" },
    { path: "glass" },
  ]);
  const overlay = layer("revision.ifcp", [
    { path: "type", attributes: { height: 2, style: { new: true } } },
  ]);
  const model = composeLayers([base, overlay], {});
  const w = model.nodes.get("window")!;
  assert.deepEqual(w.attrs.style, { own: true });
  assert.equal(w.attrs.height, 2);
  assert.deepEqual(
    w.rows
      .find((r) => r.key === "height")!
      .origins!.map((o) => [o.entry, o.via, o.value]),
    [
      [2, "type", 1],
      [1, "type", 1.2],
      [5, "type", 2],
    ],
  );
  assert.deepEqual(
    w.outgoing.map((e) => e.to),
    ["glass", "type"],
  );
  assert.equal(w.rows.find((r) => r.key === "children.frame")!.value, null);
  assert.equal(
    composeLayers([overlay, base], {}).nodes.get("window")!.attrs.height,
    1.2,
  );
  const unlink = layer("unlink", [
    { path: "window", inherits: { type: null } },
  ]);
  const detached = composeLayers([base, overlay, unlink], {}).nodes.get(
    "window",
  )!;
  assert.equal(detached.attrs.height, undefined);
  assert.deepEqual(detached.outgoing, []);
});

test("qualified overrides apply to a single instance, with the type contribution still accessible", () => {
  const base = layer("base", [
    { path: "root", children: { a: "left", b: "right" } },
    { path: "left", inherits: { type: "T" } },
    { path: "right", inherits: { type: "T" } },
    { path: "T", attributes: { rating: "R30" } },
  ]);
  const patch = layer("specific", [
    {
      path: "root/b",
      attributes: { rating: "R60", "bsi::ifc::prop::Name": "Kitchen" },
    },
  ]);
  const model = composeLayers([patch, base], {});
  assert.equal(model.nodes.size, 4);
  assert.equal(model.nodes.get("left")!.attrs.rating, "R30");
  const right = model.nodes.get("right")!;
  assert.equal(right.occurrence, "root/b");
  assert.equal(right.title, "Kitchen");
  assert.deepEqual(right.rows[0].origins, [
    { entry: 4, value: "R30", via: "T" },
    { entry: 0, value: "R60", specific: true },
  ]);
  const disabled = composeLayers([base, { ...patch, enabled: false }], {});
  assert.equal(disabled.nodes.get("right")!.attrs.rating, "R30");
  assert.equal(disabled.nodes.get("right")!.occurrence, undefined);
});

test("two storeys reusing a wall keep path-specific changes to their windows separate", () => {
  const model = composeLayers(
    [
      layer("shared", [
        { path: "building", children: { first: "wall", second: "wall" } },
        { path: "wall", children: { a: "window", b: "window" } },
        { path: "window", inherits: { type: "T" } },
        { path: "T", attributes: { rating: "R30" } },
        { path: "building/first/a", attributes: { rating: "R60" } },
        { path: "building/first/b", attributes: { rating: "R90" } },
      ]),
    ],
    {},
  );
  const child = (id: string, name: string) =>
    model.nodes.get(
      model.nodes.get(id)!.outgoing.find((e) => e.field === "children." + name)!
        .to,
    )!;
  const first = child("building", "first"),
    second = child("building", "second");
  assert.equal(child(first.path, "a").attrs.rating, "R60");
  assert.equal(child(first.path, "b").attrs.rating, "R90");
  assert.equal(child(second.path, "a").attrs.rating, "R30");
  assert.equal(child(second.path, "b").attrs.rating, "R30");
  assert.equal(model.nodes.get("T")!.attrs.rating, "R30");
});

test("broken or cyclic inheritance keeps local values and reports the unresolved relationships", () => {
  const m = composeLayers(
    [
      layer("cycle", [
        { path: "a", inherits: { type: "b" }, attributes: { own: 1 } },
        { path: "b", inherits: { type: "a" }, attributes: { other: 2 } },
        { path: "c", inherits: { type: "gone" } },
      ]),
    ],
    {},
  );
  assert.equal(m.nodes.get("a")!.attrs.own, 1);
  assert.equal(m.nodes.get("a")!.attrs.other, undefined);
  assert.deepEqual(
    m.issues.filter((i) => i.field === "inherits.type").map((i) => i.reason),
    ["cycle", "cycle", "target"],
  );
});

test("schema conflicts, versions and validation follow active layers", () => {
  const first = layer(
    "a.ifcx",
    [{ path: "a", attributes: { x: 1 } }],
    { x: { value: { dataType: "Integer" } } },
    { openaecSchema: "1" },
  );
  const last = layer(
    "b.ifcx",
    [{ path: "a", attributes: { x: "ok" } }],
    { x: { value: { dataType: "String" } } },
    { openaecSchema: "2" },
  );
  const model = composeLayers([first, last], {});
  assert.deepEqual(model.issues, []);
  assert.equal(model.inlineLayers.get("x"), 1);
  assert.ok(model.conflicts.has("x"));
  assert.equal(model.mismatch, true);
  const base = composeLayers([first, { ...last, enabled: false }], {});
  assert.equal(base.inlineLayers.get("x"), 0);
  assert.equal(base.mismatch, false);
  assert.equal(base.conflicts.size, 0);
  assert.equal(base.nodes.get("a")!.rows[0].type, "Integer");
});
test("the core accepts a missing header and retains the distinction from an empty header", () => {
  assert.equal(Object.hasOwn(parseFile('{"data":[]}').raw, "header"), false);
  assert.deepEqual(parseFile('{"header":{},"data":[]}').raw.header, {});
  assert.throws(() => parseFile('{"header":null,"data":[]}'), /format/);
});
test("invalid inputs do not collapse entries into a misleading object", () => {
  assert.throws(() => parseFile("{}"), /format/);
  assert.throws(() => read([{ path: " " }]), /node/);
  assert.throws(() => read([{}]), /format/);
  assert.throws(
    () => read([{ path: "x" }, { path: "x", attributes: [] }]),
    /format/,
  );
  assert.throws(() => read([{ path: "a", children: [] }]), /format/);
  assert.deepEqual(
    read([{ path: "x", attributes: { type: "1" } }], {
      type: { value: { dataType: "Real" } },
    }).issues.map((i) => i.reason),
    ["type"],
  );
});
