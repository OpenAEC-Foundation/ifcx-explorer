import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { assertStudioSource } from "../../integrations/studio-source-check.mjs";
function fixture() {
  const parent = path.resolve(tmpdir()),
    dir = mkdtempSync(path.join(parent, "ifcx-studio-source-"));
  const git = (...args) =>
    execFileSync("git", args, { cwd: dir, windowsHide: true });
  git("init", "-q");
  writeFileSync(path.join(dir, "app.ts"), "original\n");
  writeFileSync(path.join(dir, "core.wasm"), "original wasm");
  git("add", ".");
  git(
    "-c",
    "user.name=Source Test",
    "-c",
    "user.email=source-test@example.invalid",
    "commit",
    "-qm",
    "fixture",
  );
  writeFileSync(path.join(dir, "app.ts"), "embedded\n");
  const patch = git("diff", "--binary", "HEAD");
  const patchPath = path.join(dir, ".git", "allowed.patch");
  writeFileSync(patchPath, patch);
  return {
    dir,
    patchPath,
    close() {
      if (
        !path.resolve(dir).startsWith(parent + path.sep) ||
        !path.basename(dir).startsWith("ifcx-studio-source-")
      )
        throw Error("Unsafe test cleanup");
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
test("declared app patch is accepted but undeclared native WASM edits cannot enter a pinned build", () => {
  const f = fixture();
  try {
    assertStudioSource(f.dir, f.patchPath, []);
    writeFileSync(path.join(f.dir, "core.wasm"), "undeclared wasm");
    assert.throws(
      () => assertStudioSource(f.dir, f.patchPath, []),
      /undeclared|source/i,
    );
  } finally {
    f.close();
  }
});
test("unexpected untracked source is refused while the generated receiver is explicitly allowed", () => {
  const f = fixture();
  try {
    writeFileSync(path.join(f.dir, "receiver.ts"), "generated");
    assertStudioSource(f.dir, f.patchPath, ["receiver.ts"]);
    writeFileSync(path.join(f.dir, "extra.ts"), "undeclared import");
    assert.throws(
      () => assertStudioSource(f.dir, f.patchPath, ["receiver.ts"]),
      /undeclared|untracked/i,
    );
  } finally {
    f.close();
  }
});
