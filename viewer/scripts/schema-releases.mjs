import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { sha256 } from "./site-files.mjs";
import {
  release,
  releaseNumber,
  repository,
  schemaUri,
  schemaDefinitions,
  maxSchemaBytes,
} from "../src/inspect/schema-source.ts";

const latestCount = 2;
const pinnedHash =
  "53bc7e9073ae921000862eed7301c278ace20c43e7fca383acf816b5f366e857";
const pathFor = (version) => `schemas/v${version}/openaec.ifcx`;
const newestFirst = (a, b) => b.localeCompare(a, "en", { numeric: true });

// The package viewer keeps its own pins. This catalog is for inspect.html.
export function selectReleases(list) {
  const stable = new Map();
  for (const entry of list) {
    if (entry.draft || entry.prerelease || !entry.tag_name.startsWith("v"))
      continue;
    const version = entry.tag_name.slice(1);
    if (releaseNumber.test(version)) stable.set(version, entry);
  }
  const versions = [...stable.keys()].sort(newestFirst).slice(0, latestCount);
  assert.equal(
    versions.length,
    latestCount,
    "Missing stable ifcx-schema releases",
  );
  return versions.map((version) => {
    const uri = schemaUri(version);
    const asset = stable
      .get(version)
      .assets.find(
        (a) => a.name === "openaec.ifcx" && a.browser_download_url === uri,
      );
    assert.ok(
      asset &&
        asset.state === "uploaded" &&
        asset.size > 0 &&
        asset.size <= maxSchemaBytes,
      `Missing or invalid asset: ${uri}`,
    );
    assert.match(
      asset.digest ?? "",
      /^sha256:[a-f0-9]{64}$/,
      `Missing or invalid SHA-256 for ${uri}`,
    );
    return {
      version,
      uri,
      path: pathFor(version),
      bytes: asset.size,
      sha256: asset.digest.slice(7),
    };
  });
}
function verifyBytes(row, bytes) {
  assert.equal(row.uri, schemaUri(row.version));
  assert.equal(row.path, pathFor(row.version));
  assert.equal(bytes.length, row.bytes, row.uri);
  assert.equal(sha256(bytes), row.sha256, `Schema checksum: ${row.uri}`);
  if (row.version === release)
    assert.equal(row.sha256, pinnedHash, "Changed example schema");
  schemaDefinitions(JSON.parse(bytes.toString("utf8")), row.version);
}

async function request(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!response.ok)
    throw Error(`ifcx-schema: HTTP ${response.status} for ${url}`);
  return response;
}
export async function prepareSchemaReleases() {
  const list = [];
  for (let page = 1; ; page++) {
    const response = await request(
      `https://api.github.com/repos/${repository}/releases?per_page=100&page=${page}`,
    );
    const entries = await response.json();
    list.push(...entries);
    if (entries.length < 100) break;
  }
  const catalog = selectReleases(list);
  const files = new Map();
  for (const row of catalog) {
    // Construct the exact public URL ourselves, independent of the API response.
    const response = await request(row.uri);
    const bytes = Buffer.from(await response.arrayBuffer());
    verifyBytes(row, bytes);
    files.set(row.path, bytes);
  }
  if (!catalog.some((row) => row.version === release)) {
    const bytes = await readFile(
      new URL("../src/inspect/samples/openaec.ifcx", import.meta.url),
    );
    const row = {
      version: release,
      path: pathFor(release),
      uri: schemaUri(release),
      sha256: pinnedHash,
      bytes: bytes.length,
    };
    verifyBytes(row, bytes);
    catalog.push(row);
    files.set(row.path, bytes);
  }
  return { catalog, files };
}

export function schemaPlugin({ catalog, files }) {
  return {
    name: "ifcx-schema-releases",
    enforce: "pre",
    load(id) {
      if (!id.endsWith("/src/inspect/bundled.ts")) return null;
      const urls = catalog.map((row) => {
        this.emitFile({
          type: "asset",
          fileName: row.path,
          source: files.get(row.path),
        });
        return [row.version, "/" + row.path];
      });
      return `export const bundled=new Map(${JSON.stringify(urls)});`;
    },
  };
}

export async function verifySchemaReleases(catalog, read) {
  const versions = catalog.map((row) => row.version);
  assert.deepEqual(versions, [
    ...new Set(
      [...versions].sort(newestFirst).slice(0, latestCount).concat(release),
    ),
  ]);
  assert.ok(versions.length >= latestCount);
  for (const row of catalog) {
    assert.ok(releaseNumber.test(row.version));
    assert.equal(row.path, pathFor(row.version));
    verifyBytes(row, await read(row.path));
  }
}
