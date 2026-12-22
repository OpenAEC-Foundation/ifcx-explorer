// Run after building the opt-in adapter, with node --import tsx.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createInspector } from "../src/inspect/api.ts";
import { composeLayers, parseFile } from "../src/inspect/document.ts";
import {
  initSync,
  composeLayers as compose,
} from "../generated/inspector/ifcx_inspector_wasm.js";

initSync({
  module: readFileSync(
    new URL(
      "../generated/inspector/ifcx_inspector_wasm_bg.wasm",
      import.meta.url,
    ),
  ),
});
function sample(name) {
  return readFileSync(
    new URL("../src/inspect/samples/" + name + ".ifcx", import.meta.url),
    "utf8",
  );
}
const libraries = Object.fromEntries(
  ["openaec", "openaec-2026.52.1"].map((name) => {
    const doc = parseFile(sample(name));
    return [doc.header.dataVersion, doc.schemas];
  }),
);
function compare(texts) {
  const layers = texts.map((text, i) => ({
    name: "source-" + i,
    enabled: true,
    doc: parseFile(text),
    bytes: Buffer.byteLength(text),
  }));
  const ts = composeLayers(layers, libraries);
  const wasm = composeLayers(layers, libraries, (active) => {
    const flat = JSON.parse(
      compose(active.map((layer) => texts[layers.indexOf(layer)])),
    );
    return new Map(flat.map((item) => [item.path, item]));
  });
  const a = createInspector(ts),
    b = createInspector(wasm);
  function check(id, params) {
    assert.deepEqual(
      b.execute(id, params),
      a.execute(id, params),
      JSON.stringify({ id, params }),
    );
  }
  check("document.inspect", {});
  check("object.list", {});
  check("table.list", {});
  for (const { key } of a.execute("table.list", {}))
    check("table.read", { key });
  for (const [path, node] of ts.nodes) {
    check("object.inspect", { path });
    for (const key of Object.keys(node.attrs))
      check("attribute.history", { path, key });
  }
  console.log(
    "Inspector API parity:",
    layers.length,
    "layers,",
    ts.entries.length,
    "contributions,",
    ts.nodes.size,
    "objects",
  );
}
compare([sample("voorbeeld"), sample("wijziging")]);
compare([sample("voorbeeld-2026.52.1")]);
compare([sample("ifccad-huis")]);
compare([
  JSON.stringify({
    header: {},
    data: [
      {
        path: "window",
        inherits: { z: "first", a: "second" },
        children: { frame: null },
      },
      { path: "first", attributes: { rating: "R30" } },
      { path: "second", attributes: { rating: "R60" } },
      {
        path: "window",
        attributes: { custom: { width: 0.1, visible: false } },
      },
    ],
  }),
]);
if (process.argv.length > 2)
  compare(process.argv.slice(2).map((file) => readFileSync(file, "utf8")));
