import { test } from "node:test";
import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import {
  readPreparedManifest,
  readPreparedBlob,
  readReferenceZip,
} from "../src/prepared-reference.ts";
const hash = (b: any) => createHash("sha256").update(b).digest("hex");
const bytes = gzipSync('{"nodes":{}}');
const blob = {
  path: "/reference/" + "a".repeat(64) + "/" + hash(bytes) + ".bin",
  sha256: hash(bytes),
  bytes: bytes.length,
  rawBytes: 12,
};
const manifest = {
  version: 1,
  packageSha256: "a".repeat(64),
  parserSha256: "b".repeat(64),
  projection: blob,
  drawings: {},
};
test("prepared manifest binds same-origin immutable blobs to one package", () => {
  assert.deepEqual(readPreparedManifest(manifest), manifest);
  for (const patch of [
    { version: 2 },
    { projection: { ...blob, path: "https://other.test/a" } },
    { projection: { ...blob, path: "/reference/../a" } },
    { projection: { ...blob, rawBytes: 1e10 } },
  ])
    assert.throws(() => readPreparedManifest({ ...manifest, ...patch }));
});
test("prepared gzip payload checks exact hash, size and expansion before use", async () => {
  const fetcher: any = async () => new Response(bytes);
  assert.equal(await readPreparedBlob(blob, fetcher), '{"nodes":{}}');
  await assert.rejects(
    readPreparedBlob({ ...blob, sha256: "0".repeat(64) }, fetcher),
    /hash/,
  );
  await assert.rejects(
    readPreparedBlob({ ...blob, rawBytes: 5 }, fetcher),
    /size|limit/,
  );
  await assert.rejects(
    readPreparedBlob(
      blob,
      async () => new Response("missing", { status: 404 }),
    ),
    /404/,
  );
});

test("lazy CAD fallback accepts only the exact original reference ZIP", async () => {
  const zip = new Uint8Array([80, 75, 3, 4]);
  assert.deepEqual(
    await readReferenceZip(hash(zip), async () => new Response(zip)),
    zip,
  );
  await assert.rejects(
    readReferenceZip("0".repeat(64), async () => new Response(zip)),
    /hash/,
  );
});
