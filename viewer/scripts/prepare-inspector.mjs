import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { readFileSync, existsSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";

const root = fileURLToPath(new URL("../../", import.meta.url));
execFileSync(
  process.env.PYTHON ?? "python",
  [path.join(root, "viewer/scripts/beatrix_sections.py")],
  { cwd: root, stdio: "inherit", windowsHide: true },
);
const dir = path.join(root, "viewer/generated/inspector");
const inputs = ["Cargo.toml", "Cargo.lock", "src/lib.rs"].map((name) =>
  path.join(root, "compat/inspector-wasm", name),
);
const outputs = ["js", "d.ts", "wasm"].map((s) =>
  path.join(dir, "ifcx_inspector_wasm" + (s === "wasm" ? "_bg" : "") + "." + s),
);
const stamp = path.join(dir, ".inputs");
function digest(files) {
  const hash = createHash("sha256");
  for (const file of files) hash.update(readFileSync(file));
  return hash.digest("hex");
}
const files = [fileURLToPath(import.meta.url), ...inputs, ...outputs];
if (
  process.argv.includes("--force") ||
  !existsSync(stamp) ||
  !outputs.every(existsSync) ||
  readFileSync(stamp, "utf8") !== digest(files)
) {
  execFileSync(
    "wasm-pack",
    [
      "build",
      "compat/inspector-wasm",
      "--target",
      "web",
      "--release",
      "--out-dir",
      "../../viewer/generated/inspector",
      "--",
      "--locked",
    ],
    {
      cwd: root,
      env: {
        ...process.env,
        CARGO_TARGET_DIR:
          process.env.CARGO_TARGET_DIR || path.join(root, "target"),
      },
      stdio: "inherit",
      windowsHide: true,
    },
  );
  writeFileSync(stamp, digest(files));
}
