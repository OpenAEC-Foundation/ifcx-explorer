import {
  readFile,
  writeFile,
  mkdir,
  rm,
  readdir,
  stat,
  lstat,
} from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { build } from "vite";
import { prepareSchemaReleases, schemaPlugin, verifySchemaReleases } from "./schema-releases.mjs";
import { sourceDeliveryStatus } from "./source-delivery.mjs";
import { blueprintInventory } from "./site-inventory.mjs";
import {
  stageFiles,
  safeSitePath,
  sha256,
  publicationStatus,
  assertOwnedOutput,
} from "./site-files.mjs";
const root = fileURLToPath(new URL("../../", import.meta.url)),
  viewer = path.join(root, "viewer"),
  release = path.join(viewer, "release");
if (process.argv.length > 2)
  throw Error(
    "build:site takes no arguments; its WASM build and clean inventory are mandatory",
  );
function run(command, args, cwd = root) {
  execFileSync(command, args, { cwd, stdio: "inherit", windowsHide: true });
}
async function removeOwned(name) {
  const target = path.resolve(release, name);
  if (
    !target.startsWith(release + path.sep) ||
    !["public", "site"].includes(name)
  )
    throw Error("Unsafe release cleanup");
  await assertOwnedOutput(release, target);
  return rm(target, { recursive: true, force: true });
}
const commit = execFileSync("git", ["rev-parse", "HEAD"], {
  cwd: root,
  encoding: "utf8",
}).trim();
const dirty = !!execFileSync(
  "git",
  ["status", "--porcelain", "--untracked-files=normal"],
  { cwd: root, encoding: "utf8" },
).trim();
await assertOwnedOutput(viewer, release);
const schemas = await prepareSchemaReleases();
console.log("Offline OpenAEC schemas:", schemas.catalog.map(row => row.version).join(", "));
run(process.execPath, [path.join(viewer, "scripts/prepare-inspector.mjs"), "--force"]);
run("wasm-pack", [
  "build",
  "crates/ifcx-wasm",
  "--target",
  "web",
  "--release",
  "--",
  "--locked",
]);
run(process.execPath, [path.join(viewer, "scripts/prepare.mjs")]);
run(
  process.execPath,
  [path.join(viewer, "node_modules/typescript/bin/tsc"), "--noEmit"],
  viewer,
);
if ((await lstat(release).catch(() => null))?.isSymbolicLink())
  throw Error("Release directory may not be a symlink");
await mkdir(release, { recursive: true });
await removeOwned("public");
await removeOwned("site");
const sourceStatus = await sourceDeliveryStatus(root);
if (!sourceStatus.valid) throw Error("Source delivery: " + sourceStatus.reason);
run(process.env.PYTHON ?? "python", ["publication/source-release.py", "build"]);
// The web app ships just the Inspector. Keep the native Studio fixtures
// available for regression tests and their license texts in the source kit.
const entries = await blueprintInventory(root);
async function extra(source, dest) {
  const bytes = await readFile(path.join(root, source));
  entries.push({
    source: path.join(root, source),
    path: dest,
    sha256: sha256(bytes),
  });
}
for (const [source, dest] of [
  ["viewer/public/ocs/app/LICENSE","legal/licenses/ocs-LICENSE"],
  ["viewer/public/ocs/app/document/LICENSE","legal/licenses/ocdocument-LICENSE"],
  ["viewer/release/ifcx-source.tar.gz", "legal/ifcx-source.tar.gz"],
  ["viewer/release/source-report.json", "legal/source-report.json"],
  [
    "publication/source-delivery/manifest.json",
    "legal/source-supplement/source-delivery.json",
  ],
  ["viewer/vendor/studios/calc-NOTICE.txt", "legal/licenses/calc-NOTICE.txt"],
  [
    "viewer/vendor/studios/calc-license-origin.json",
    "legal/source-supplement/studios/calc-license-origin.json",
  ],
  [
    "publication/assets/source.json",
    "legal/source-supplement/ocs/video-placeholder-source.json",
  ],
  ["LICENSE", "legal/licenses/Explorer-LICENSE.txt"],
  ["LICENSE-MIT", "legal/licenses/Explorer-MIT.txt"],
  ["LICENSE-LGPL-3.0", "legal/licenses/Explorer-LGPL-3.0.txt"],
  ["COPYING-GPL-3.0", "legal/licenses/Explorer-GPL-3.0.txt"],
  ["THIRD_PARTY_NOTICES.md", "legal/THIRD_PARTY_NOTICES.md"],
  ["publication/release-gates.json", "legal/release-gates.json"],
  [
    "viewer/vendor/ocs/native-source/build.json",
    "legal/source-supplement/ocs/build.json",
  ],
  [
    "viewer/vendor/ocs/native-source/Cargo.lock",
    "legal/source-supplement/ocs/Cargo.lock",
  ],
  [
    "viewer/vendor/ocs/native-source/ocs.patch",
    "legal/source-supplement/ocs/ocs.patch",
  ],
  [
    "viewer/vendor/ocs/native-source/document.patch",
    "legal/source-supplement/ocs/document.patch",
  ],
  ["integrations/pins.json", "legal/source-supplement/studios/pins.json"],
  [
    "integrations/embedded-receiver.ts",
    "legal/source-supplement/studios/embedded-receiver.ts",
  ],
  [
    "viewer/vendor/ocs/ocs-bridge.mjs",
    "legal/source-supplement/ocs/ocs-bridge.mjs",
  ],
  [
    "viewer/vendor/ocs/ocs-selection.mjs",
    "legal/source-supplement/ocs/ocs-selection.mjs",
  ],
  [
    "viewer/vendor/ocs/ocs-messages.mjs",
    "legal/source-supplement/ocs/ocs-messages.mjs",
  ],
  ["publication/SOURCE-DELIVERY.md", "legal/source-supplement/README.md"],
  [
    "publication/source-review.json",
    "legal/source-supplement/source-review.json",
  ],
  ["viewer/node_modules/three/LICENSE", "legal/licenses/Three-MIT.txt"],
])
  await extra(source, dest);
for (const name of await readdir(path.join(root, "licenses")))
  await extra("licenses/" + name, "legal/licenses/" + name);
for (const app of ["calc", "planner", "pile"]) {
  await extra(
    `integrations/embedded/${app}.patch`,
    `legal/source-supplement/studios/${app}.patch`,
  );
  const m = JSON.parse(
    await readFile(
      path.join(root, `viewer/vendor/studios/${app}.json`),
      "utf8",
    ),
  );
  await extra(
    `viewer/vendor/studios/${app}.json`,
    `legal/source-supplement/studios/${app}.json`,
  );
  for (const notice of m.additionalLicenses ?? []) await extra(`viewer/vendor/studios/${safeSitePath(notice.path)}`,`legal/licenses/${safeSitePath(notice.path)}`);
  await extra(
    `viewer/vendor/studios/${m.license}`,
    `legal/licenses/${m.license}`,
  );
}
const calcLicense = path.join(root, "viewer/vendor/studios/calc-LICENSE");
if (
  (await stat(calcLicense).catch(() => false)) &&
  !entries.some((e) => e.path === "legal/licenses/calc-LICENSE")
)
  await extra(
    "viewer/vendor/studios/calc-LICENSE",
    "legal/licenses/calc-LICENSE",
  );
await stageFiles(entries, path.join(release, "public"));
const { blockers: blocked } = await publicationStatus(root);
const legal = `<!doctype html><html lang="nl"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Bronnen en licenties · IFCX Explorer</title><style>body{font:16px system-ui;max-width:60rem;margin:3rem auto;padding:0 1rem;line-height:1.6}a{color:#a76100}</style><h1>Bronnen en licenties</h1><p>Beatrix · Model, plattegrond, voorbeeldplanning en fictieve begroting. Dit voorbeeld bevat een <a href="https://github.com/OpenAEC-Foundation/ifcx-schema/tree/0f9eaa8e56edf621ea531cda90ea3a54fb7f3ce7">ontwikkelversie van het OpenAEC-schema</a> (MPL-2.0). De Studio’s zijn geen onderdeel van de webapp.</p><p><a href="ifcx-source.tar.gz">Bronpakket downloaden</a> · <a href="source-report.json">Omvang en SHA-256</a> · <a href="THIRD_PARTY_NOTICES.md">Volledige bronvermelding</a> · <a href="source-supplement/README.md">Bronversies, wijzigingen en beschikbaarheid</a> · <a href="/">Terug naar Explorer</a></p><ul><li><a href="licenses/Explorer-LICENSE.txt">IFCX Explorer · MIT OR LGPL-3.0-or-later</a> · <a href="licenses/Explorer-MIT.txt">MIT</a> · <a href="licenses/Explorer-LGPL-3.0.txt">LGPL3</a> · <a href="licenses/Explorer-GPL-3.0.txt">GPL3</a></li><li><a href="licenses/ocs-LICENSE">Open CAD Studio · GPL3</a></li><li><a href="licenses/ocdocument-LICENSE">OpenCADDocument · MPL2</a></li><li><a href="licenses/planner-LICENSE">Planner · licentietekst</a></li><li><a href="licenses/pile-LICENSE">Pile Plan · licentietekst</a></li><li><a href="licenses/calc-LICENSE">Calc · LGPL3</a> · <a href="source-supplement/studios/calc-license-origin.json">herkomst</a></li><li><a href="licenses/Three-MIT.txt">Three.js · MIT</a></li><li><a href="/blueprint/LICENSE-CC-BY-SA-4.0.txt">OpenAEC Blueprint · CC BY-SA4.0</a></li></ul><p>${blocked.length ? "Dit is een publicatiekandidaat. De open punten staan in " : "De vastgelegde publicatiepunten staan in "}<a href="release-gates.json">het uitgifteregister</a>.</p></html>`;
await writeFile(path.join(release, "public/legal/index.html"), legal);
await build({
  root: viewer,
  mode: "publication",
  plugins: [schemaPlugin(schemas)],
  worker: {format: "es"},
  configFile: false,
  envDir: false,
  envPrefix: "IFCX_PUBLIC_",
  base: "/",
  publicDir: path.join(release, "public"),
  build: {
    outDir: path.join(release, "site"), emptyOutDir: true,
    rollupOptions: { input: ["index.html","inspect.html","beatrix.html"].map(name => path.join(viewer, name)) },
  },
});
await verifySchemaReleases(schemas.catalog, name => readFile(path.join(release, "site", name)));
const files = [];
async function inventory(dir, prefix = "") {
  for (const item of await readdir(dir, { withFileTypes: true })) {
    const rel = prefix + item.name;
    if (item.isSymbolicLink()) throw Error("Symlink in site output");
    if (item.isDirectory())
      await inventory(path.join(dir, item.name), rel + "/");
    else {
      const bytes = await readFile(path.join(dir, item.name));
      files.push({ path: rel, bytes: bytes.length, sha256: sha256(bytes) });
    }
  }
}
await inventory(path.join(release, "site"));
files.sort((a, b) => a.path.localeCompare(b.path, "en"));
const manifest = {
  version: 1,
  schemaReleases: schemas.catalog,
  commit,
  dirty,
  publicReleaseReady: blocked.length === 0 && !dirty,
  blockers: blocked,
  files,
};
const manifestBytes = Buffer.from(JSON.stringify(manifest, null, 2) + "\n");
await writeFile(
  path.join(release, "site/release-manifest.json"),
  manifestBytes,
);
run("tar", [
  "-czf",
  path.join(release, "ifcx-website.tar.gz"),
  "-C",
  path.join(release, "site"),
  ".",
]);
const archive = await readFile(path.join(release, "ifcx-website.tar.gz"));
const report = {
  schemaReleases: schemas.catalog,
  source: JSON.parse(
    await readFile(path.join(release, "source-report.json"), "utf8"),
  ),
  version: 1,
  commit,
  dirty,
  publicReleaseReady: blocked.length === 0 && !dirty,
  blockers: blocked,
  hosting: { base: "/", sameOrigin: true, backendRequired: false },
  fileCount: files.length + 1,
  siteBytes: files.reduce((n, f) => n + f.bytes, 0) + manifestBytes.length,
  archive: {
    name: "ifcx-website.tar.gz",
    bytes: archive.length,
    sha256: sha256(archive),
  },
};
await writeFile(
  path.join(release, "release-report.json"),
  JSON.stringify(report, null, 2) + "\n",
);
await writeFile(
  path.join(release, "SHA256SUMS"),
  sha256(archive) +
    "  ifcx-website.tar.gz\n" +
    report.source.sha256 +
    "  ifcx-source.tar.gz\n",
);
console.log(JSON.stringify(report, null, 2));
console.log(
  "Prepared website candidate in viewer/release/site. No deployment performed. Run pnpm check:publication before public delivery.",
);
