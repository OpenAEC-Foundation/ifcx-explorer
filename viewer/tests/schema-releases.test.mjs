import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { sha256 } from "../scripts/site-files.mjs";
import {
  selectReleases,
  prepareSchemaReleases,
  schemaPlugin,
  verifySchemaReleases,
} from "../scripts/schema-releases.mjs";
import { schemaUri, release } from "../src/inspect/schema-source.ts";

function fixture(version) {
  const uri = schemaUri(version);
  const bytes = Buffer.from(
    JSON.stringify({
      header: { id: uri, dataVersion: version },
      schemas: { demo: { value: { dataType: "String" } } },
      imports: [],
      data: [],
    }),
  );
  const row = {
    tag_name: "v" + version,
    draft: false,
    prerelease: false,
    assets: [
      {
        name: "openaec.ifcx",
        browser_download_url: uri,
        size: bytes.length,
        state: "uploaded",
        digest: "sha256:" + sha256(bytes),
      },
    ],
  };
  return { row, bytes };
}
test("publication selects the two highest stable schema versions and rejects incomplete releases", () => {
  const versions = ["2027.10.2", "2026.52.9", "2027.9.4", "2027.10.10"];
  const list = versions.map((v) => fixture(v).row);
  list.push(
    { ...fixture("2028.1.0").row, prerelease: true },
    { ...fixture("2028.2.0").row, draft: true },
    fixture("latest").row,
  );
  assert.deepEqual(
    selectReleases(list).map((r) => r.version),
    ["2027.10.10", "2027.10.2"],
  );
  const broken = fixture("2027.11.0").row;
  delete broken.assets[0].digest;
  assert.throws(() => selectReleases([...list, broken]), /invalid SHA-256/);
  broken.assets[0].browser_download_url =
    "https://invalid.example/openaec.ifcx";
  assert.throws(() => selectReleases([...list, broken]), /invalid asset/);
});

test("production inspector uses the new catalog, keeps the examples offline and verifies the actual files", async (t) => {
  const a = fixture("2027.1.0"),
    b = fixture("2027.2.0");
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    calls.push(url);
    if (
      url.startsWith(
        "https://api.github.com/repos/OpenAEC-Foundation/ifcx-schema/releases?",
      )
    )
      return Response.json([a.row, b.row]);
    if (url === schemaUri("2027.1.0")) return new Response(a.bytes);
    if (url === schemaUri("2027.2.0")) return new Response(b.bytes);
    throw Error("Unexpected request " + url);
  });
  const result = await prepareSchemaReleases();
  assert.equal(calls.length, 3);
  assert.deepEqual(
    result.catalog.map((r) => r.version),
    ["2027.2.0", "2027.1.0", release],
  );
  const { output } = await build({
    root: fileURLToPath(new URL("../", import.meta.url)),
    configFile: false,
    mode: "publication",
    plugins: [schemaPlugin(result)],
    publicDir: false,
    logLevel: "error",
    build: {
      write: false,
      rollupOptions: {
        input: fileURLToPath(new URL("../inspect.html", import.meta.url)),
      },
    },
  });
  const assets = new Map(
    output.filter((f) => f.type === "asset").map((f) => [f.fileName, f.source]),
  );
  await verifySchemaReleases(result.catalog, (name) => assets.get(name));
  const code = output
    .filter((f) => f.type === "chunk")
    .map((f) => f.code)
    .join("");
  for (const row of result.catalog) assert.ok(code.includes("/" + row.path));
  assert.ok(
    ![...assets.keys()].some(
      (n) => n.startsWith("assets/openaec-") && n.endsWith(".ifcx"),
    ),
  );
  const changed = Buffer.from(b.bytes);
  changed[0] ^= 1;
  await assert.rejects(
    verifySchemaReleases(result.catalog, () => changed),
    /checksum/,
  );
  b.bytes = changed;
  await assert.rejects(prepareSchemaReleases(), /checksum/);
});
