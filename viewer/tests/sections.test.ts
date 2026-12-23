import "./initialize-inspector";
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { composeLayers } from "../src/inspect/document";
import { createInspector } from "../src/inspect/api";
import { readUpload } from "../src/inspect/beatrix";
import {
  addressLabel,
  inputBytes,
  isZip,
  sectionAt,
} from "../src/inspect/sections";
import { originDetails } from "../src/inspect/layers";
import { layerTitle } from "../src/inspect/layer-title";

// Use the same checkout as the compiled reader, including on clean CI hosts.
function sectionExamples() {
  const manifest = fileURLToPath(
    new URL("../../compat/inspector-wasm/Cargo.toml", import.meta.url),
  );
  const metadata = JSON.parse(
    execFileSync(
      "cargo",
      [
        "metadata",
        "--locked",
        "--offline",
        "--format-version",
        "1",
        "--manifest-path",
        manifest,
        "--filter-platform",
        "wasm32-unknown-unknown",
      ],
      { encoding: "utf8", maxBuffer: 8 * 1024 * 1024 },
    ),
  );
  const storage = metadata.packages.find(
    (p: { name: string }) => p.name === "ifcx-storage",
  );
  const core = metadata.packages.find(
    (p: { name: string }) => p.name === "ifcx-core",
  );
  assert.ok(
    storage?.source?.startsWith("git+"),
    "Expected the pinned ifcx-storage Git dependency",
  );
  assert.equal(storage.source, core?.source);
  return resolve(dirname(storage.manifest_path), "../../examples/sections");
}

// The physical order is the reverse of the authored order. Two sections
// form the first layer.
function fixture() {
  return new Blob([
    execFileSync(
      process.env.PYTHON ?? "python",
      [
        "-c",
        `
import io, sys, zipfile
out = io.BytesIO()
with zipfile.ZipFile(out, 'w', compression=zipfile.ZIP_DEFLATED) as z:
    for name in ['index.json','openaec-layers.json','tables/note.ndjson']:
        z.write(name)
sys.stdout.buffer.write(out.getvalue())`,
      ],
      { cwd: sectionExamples() },
    ),
  ]);
}

test("package detection uses the content and rejects damaged archives", async () => {
  assert.equal(await isZip(new Blob(['{"data":[]}'])), false);
  assert.equal(await isZip(fixture()), true);
  await assert.rejects(
    readUpload(new Blob([new Uint8Array([80, 75, 3, 4])]), "broken.ifcx"),
    /sections/,
  );
});

test("WASM keeps section provenance through composition, reordering and disabling a layer", async () => {
  const file = fixture();
  const layers = await readUpload(file, "Example.ifcx");
  assert.deepEqual(
    layers.map((l) => l.name),
    ["base.ifcx", "overlay.ifcx"],
  );
  assert.equal(inputBytes(layers), file.size);
  assert.equal(inputBytes(layers.slice(1)), file.size);
  assert.equal(sectionAt(layers[0], 0)?.index, 2);
  assert.equal(addressLabel(layers[0], 1), "S1 · nodes[0] · data[1]");
  assert.equal(sectionAt(layers[0], 2), undefined);
  assert.deepEqual(layers[0].doc.data[1].children, { old: null });
  const model = composeLayers(layers, {});
  const { execute } = createInspector(model);
  const snapshot = execute("document.inspect", {}).layers[0].packageSource!;
  assert.equal(layerTitle({ name: "base.ifcx" }), "base.ifcx");
  assert.equal(layerTitle(layers[0]), "Base");
  assert.equal(
    layerTitle({
      name: "old-name.ifccad",
      packageSource: { ...snapshot, id: "urn:beatrix:ground:cad" },
    }),
    "Plattegrond begane grond",
  );
  assert.equal(snapshot.path, "base.ifcx");
  assert.equal(snapshot.archive.sections, 3);
  snapshot.sections[0].index = 111;
  const key = "vendor::note";
  assert.deepEqual(
    execute("attribute.history", { path: "/wall", key }).map((o) => o.section),
    [
      { index: 2, node: 0 },
      { index: 0, node: 0 },
    ],
  );
  assert.deepEqual(execute("table.read", { key }).rows[0].source?.section, {
    index: 0,
    node: 0,
  });
  const node = model.nodes.get("/wall")!;
  assert.equal(node.attrs["vendor::note"], "Override");
  const row = node.rows.find((r) => r.key === "vendor::note")!;
  const html = originDetails(model, node, row);
  assert.match(html, /S0 · nodes\[0\]/);
  assert.match(html, /S2 · nodes\[0\]/);
  assert.match(html, /Example.ifcx/);
  const reversed = composeLayers([...layers].reverse(), {});
  assert.equal(reversed.nodes.get("/wall")?.attrs["vendor::note"], "Original");
  const disabled = composeLayers(
    [layers[0], { ...layers[1], enabled: false }],
    {},
  );
  assert.equal(disabled.nodes.get("/wall")?.attrs["vendor::note"], "Original");
});
