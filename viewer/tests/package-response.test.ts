import { test } from "node:test";
import assert from "node:assert/strict";
import { readPackageResponse } from "../src/package-response.ts";
test("HTML fallback and missing package report availability instead of ZIP parser error", async () => {
  await assert.rejects(
    readPackageResponse(
      new Response("<html>fallback</html>", {
        headers: { "content-type": "text/html" },
      }),
    ),
    /nog niet beschikbaar/,
  );
  await assert.rejects(
    readPackageResponse(new Response("missing", { status: 404 })),
    /ontbreekt/,
  );
  await assert.rejects(
    readPackageResponse(new Response("not a zip")),
    /geen geldig ZIP/,
  );
  const bytes = await readPackageResponse(
    new Response(new Uint8Array([80, 75, 3, 4, 0])),
  );
  assert.equal(bytes.byteLength, 5);
});
