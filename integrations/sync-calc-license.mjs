import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { createHash } from "node:crypto";
import { calcLicenseNotice, writeCalcLicense } from "./calc-license.mjs";
import { assertStudioSource } from "./studio-source-check.mjs";
const root = fileURLToPath(new URL("../", import.meta.url)),
  pins = JSON.parse(
    await readFile(path.join(root, "integrations/pins.json"), "utf8"),
  ),
  source = path.join(
    root,
    process.env.IFCX_STUDIO_SOURCE_ROOT ?? ".studio-dev/embedded-sources",
    "calc",
  ),
  file = path.join(root, "viewer/vendor/studios/calc.json"),
  manifest = JSON.parse(await readFile(file, "utf8")),
  patch = path.join(root, "integrations/embedded/calc.patch");
if (manifest.commit !== pins.calc.commit)
  throw Error("Rebuild Calc after a repin before syncing its notice");
const patchHash = createHash("sha256")
  .update(await readFile(patch))
  .digest("hex");
if (manifest.patchSha256 !== patchHash)
  throw Error(
    "Runtime patch changed: rebuild Calc, do not update licence metadata alone",
  );
assertStudioSource(source, patch, []);
const facts = await writeCalcLicense(
  root,
  await calcLicenseNotice(root, source, pins.calc.commit),
);
await writeFile(
  file,
  JSON.stringify({ ...manifest, ...facts }, null, 2) + "\n",
);
console.log(
  "Calc licence notice synchronized; runtime archive bytes unchanged.",
);
