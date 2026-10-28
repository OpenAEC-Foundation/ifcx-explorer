import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { prepareNativeCad } from "../src/native-cad.ts";
import { createHash } from "node:crypto";
const api = await import("../public/ocs/app/document/browser.js");
await api.default({
  module_or_path: readFileSync(
    new URL("../public/ocs/app/document/browser_bg.wasm", import.meta.url),
  ),
});
for (const [name, id, views] of [
  ["pp21", 7, 2],
  ["cp21", 8, 14],
  ["bds21", 9, 5],
] as const)
  test(`${name} complete technical source sheet opens through real native IFCX route`, async () => {
    const bytes = gunzipSync(
        readFileSync(
          new URL(
            `../../crates/ifcx-reference/data/${name}.ifcx.gz`,
            import.meta.url,
          ),
        ),
      ),
      doc = JSON.parse(bytes.toString("utf-8"));
    const project: any = {
      nodes: Object.fromEntries(doc.data.map((n: any) => [n.path, n])),
      links: [],
      warnings: [],
    };
    const source = {
      name: name + ".ifcx",
      data: bytes.toString("base64"),
      sha256: createHash("sha256").update(bytes).digest("hex"),
      rich: true,
    };
    const result = await prepareNativeCad(
      source,
      project,
      `/cad/d${id}`,
      async (n, b) => JSON.parse(api.open_ifccad(n, b)),
    );
    assert.ok(result.mappings.length > 1000);
    assert.ok(
      result.mappings.some(
        (m) =>
          m.layout ===
          name
            .toUpperCase()
            .replace("PP21", "PP-21")
            .replace("CP21", "CP-21")
            .replace("BDS21", "BDS-21"),
      ),
    );
    assert.equal(
      doc.data.filter((n: any) => n.attributes["ifccad::viewport"]).length,
      views,
    );
    assert.ok(result.diagnostics.every((d) => d.action !== "loss"));
  });
