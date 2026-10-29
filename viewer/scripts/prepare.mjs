import { copyFile, mkdir, readdir, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
await mkdir(path.join(root, "viewer/generated"), { recursive: true });
for (const file of await readdir(path.join(root, "crates/ifcx-wasm/pkg"))) {
  if (/\.(js|wasm|ts)$/.test(file)) {
    await copyFile(
      path.join(root, "crates/ifcx-wasm/pkg", file),
      path.join(root, "viewer/generated", file),
    );
  }
}
// Remove the retired public example from existing developer installations.
await rm(path.join(root, "viewer/public/reference-entree.ifcx.zip"), {
  force: true,
});
await copyFile(
  path.join(root, "examples/reference-school.ifcx.zip"),
  path.join(root, "viewer/public/reference-school.ifcx.zip"),
);

await import('./prepare-ocs.mjs');

await import('./prepare-studios.mjs');
