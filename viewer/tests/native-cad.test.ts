import { gunzipSync } from "node:zlib";
import { test } from "node:test";
import assert from "node:assert/strict";
import { prepareNativeCad } from "../src/native-cad.ts";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
const data = Buffer.from('{"data":[],"note":"native IFCX"}');
const source: any = {
  name: "ground.ifcx",
  data: data.toString("base64"),
  sha256: createHash("sha256").update(data).digest("hex"),
  rich: true,
};
const p: any = {
  nodes: {
    "/cad/d1/e1": {
      attributes: { "ifccad::entity": {}, "openaec::drawingRef": "/cad/d1" },
    },
  },
  links: [],
  warnings: [],
};
const output: any = {
  validation: { strictAvailable: true, status: "valid" },
  preview: {
    backend: "opencaddocument",
    viewerSelection: {
      qualification: "pinnedStudioIfcxImport",
      format: "ifccad",
      entities: [{ path: "/cad/d1/e1", handle: "ABC", layout: "Model" }],
    },
    diagnostics: [],
  },
};
test("native route passes exact IFCX bytes and imports its own map without reading DXF cache", async () => {
  let called = false;
  const native = await prepareNativeCad(
    source,
    p,
    "/cad/d1",
    async (name, bytes) => {
      called = true;
      assert.equal(name, "ground.ifcx");
      assert.deepEqual(Buffer.from(bytes), data);
      return output;
    },
  );
  assert.equal(called, true);
  assert.equal(native.name, "ground.ifcx");
  assert.equal(native.data, source.data);
  assert.equal(native.format, "IFCX");
  assert.deepEqual(native.mappings, [
    { entity: "/cad/d1/e1", handle: "ABC", layout: "Model" },
  ]);
});
test("bad bytes, old DXF mapping, incomplete native validation and foreign IDs never fall back", async () => {
  for (const bad of [
    { ...source, name: "ground.dxf" },
    { ...source, sha256: "a".repeat(64) },
  ])
    await assert.rejects(
      prepareNativeCad(bad, p, "/cad/d1", async () => output),
    );
  for (const result of [
    { ...output, validation: { strictAvailable: false } },
    {
      ...output,
      preview: {
        ...output.preview,
        viewerSelection: { format: "DXF", entities: [] },
      },
    },
    {
      ...output,
      preview: {
        ...output.preview,
        viewerSelection: {
          ...output.preview.viewerSelection,
          entities: [{ path: "/other", handle: "A", layout: "Model" }],
        },
      },
    },
  ])
    await assert.rejects(
      prepareNativeCad(source, p, "/cad/d1", async () => result),
    );
});
test("stale native annotations are blocked while a stale legacy DXF cache alone does not block IFCX", async () => {
  const stale = {
    ...p,
    warnings: [{ code: "STALE_DERIVATION", node: "/cad/d1" }],
  };
  await assert.doesNotReject(
    prepareNativeCad(source, stale, "/cad/d1", async () => output),
  );
  stale.warnings.push({ code: "STALE_DERIVATION", node: "/cad/d1/e1" });
  let opened = false;
  await assert.rejects(
    prepareNativeCad(source, stale, "/cad/d1", async () => {
      opened = true;
      return output;
    }),
    /Verouderde IFCX-afleiding/,
  );
  assert.equal(opened, false);
});
test("real Explorer Document WASM imports the original BP-21 IFCX and supplies 2779 native mappings", async () => {
  const api = await import("../public/ocs/app/document/browser.js");
  await api.default({
    module_or_path: readFileSync(
      new URL("../public/ocs/app/document/browser_bg.wasm", import.meta.url),
    ),
  });
  const bytes = gunzipSync(readFileSync(new URL("../../crates/ifcx-reference/data/bp21.ifcx.gz", import.meta.url)));
  const doc = JSON.parse(bytes.toString("utf8"));
  const nativeSource = {
    name: "ground.ifcx",
    data: bytes.toString("base64"),
    sha256: createHash("sha256").update(bytes).digest("hex"),
    rich: true,
  };
  const project: any = {
    nodes: Object.fromEntries(doc.data.map((n: any) => [n.path, n])),
    links: [],
    warnings: [],
  };
  const result = await prepareNativeCad(
    nativeSource,
    project,
    "/cad/d1",
    async (name, bytes) => JSON.parse(api.open_ifccad(name, bytes)),
  );
  assert.equal(result.mappings.length, 2779);
  assert.equal(result.format, "IFCX");
  assert.ok(result.mappings.some((m) => m.layout === "BG-01"));
  assert.ok(result.diagnostics.every((d) => d.action !== "loss"));
});
