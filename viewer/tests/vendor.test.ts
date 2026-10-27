import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
test("vendored Blueprint assets match the recorded checkpoint bytes", () => {
  const root = new URL("../public/blueprint/", import.meta.url);
  const source = JSON.parse(readFileSync(new URL("source.json", root), "utf8"));
  assert.equal(source.commit, "cff396557c54271815d1de208b2737805ccd98db");
  for (const file of source.files) {
    assert.equal(
      createHash("sha256")
        .update(readFileSync(new URL(file.path, root)))
        .digest("hex"),
      file.sha256,
      file.path,
    );
  }
});
