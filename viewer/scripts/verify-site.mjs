import { readFile, readdir, mkdtemp, rm } from "node:fs/promises";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { verifySchemaReleases } from "./schema-releases.mjs";
import { sha256, safeSitePath, publicationStatus } from "./site-files.mjs";
const root = fileURLToPath(new URL("../../", import.meta.url)),
  release = path.join(root, "viewer/release"),
  site = path.join(release, "site");
const report = JSON.parse(
  await readFile(path.join(release, "release-report.json"), "utf8"),
);
const manifest = JSON.parse(
  await readFile(path.join(site, "release-manifest.json"), "utf8"),
);
assert.deepEqual(report.schemaReleases, manifest.schemaReleases);
await verifySchemaReleases(manifest.schemaReleases, name => readFile(path.join(site, name)));
const actual = [];
let total = 0;
async function walk(dir, prefix = "") {
  for (const item of await readdir(dir, { withFileTypes: true })) {
    assert.ok(!item.isSymbolicLink());
    const name = prefix + item.name;
    if (item.isDirectory()) await walk(path.join(dir, item.name), name + "/");
    else {
      actual.push(name);
      total += (await readFile(path.join(dir, item.name))).length;
    }
  }
}
await walk(site);
const expected = manifest.files.map((f) => safeSitePath(f.path));
assert.deepEqual(
  actual.filter((n) => n !== "release-manifest.json").sort(),
  expected.sort(),
);
for (const f of manifest.files) {
  const bytes = await readFile(path.join(site, ...f.path.split("/")));
  assert.equal(bytes.length, f.bytes, f.path);
  assert.equal(sha256(bytes), f.sha256, f.path);
}
assert.deepEqual(report.blockers, (await publicationStatus(root)).blockers);
assert.equal(
  total,
  report.siteBytes,
  "Report must include the complete actual website size",
);
assert.equal(actual.length, report.fileCount);
assert.equal(report.commit, manifest.commit);
assert.equal(report.dirty, manifest.dirty);
assert.deepEqual(report.blockers, manifest.blockers);
for (const name of [
  "index.html",
  "inspect.html",
  "beatrix.html",
  "reference-school.ifcx.zip",
  "legal/index.html",
  "legal/ifcx-source.tar.gz",
  "legal/source-report.json",
  "studios/calc/index.html",
  "studios/calc/isolated.js",
  "studios/planner/index.html",
  "studios/pile/index.html",
  "ocs/app/index.html",
])
  assert.ok(actual.includes(name), name);
const bytes = await readFile(path.join(release, "ifcx-website.tar.gz"));
assert.equal(bytes.length, report.archive.bytes);
assert.equal(sha256(bytes), report.archive.sha256);
const archiveFiles = execFileSync(
  "tar",
  ["-tzf", path.join(release, "ifcx-website.tar.gz")],
  { encoding: "utf8", windowsHide: true, maxBuffer: 10 * 1024 * 1024 },
)
  .split(/\r?\n/)
  .map((n) => n.replace(/^\.\//, ""))
  .filter((n) => n && !n.endsWith("/"));
assert.deepEqual(archiveFiles.sort(), actual.sort());
assert.ok(!actual.some((n) => n.includes("OpenCADStudio-1e5be84aa577cff0")));
console.log(
  JSON.stringify(
    {
      verifiedFiles: actual.length,
      siteBytes: total,
      archiveBytes: bytes.length,
      blockers: report.blockers,
    },
    null,
    2,
  ),
);

assert.equal(report.publicReleaseReady, manifest.publicReleaseReady);
assert.equal(
  report.publicReleaseReady,
  report.blockers.length === 0 && !report.dirty,
);
assert.equal(
  (await readFile(path.join(release, "SHA256SUMS"), "utf8")).trim(),
  sha256(bytes) +
    "  ifcx-website.tar.gz\n" +
    report.source.sha256 +
    "  ifcx-source.tar.gz",
);
// Verify promoted archive bytes, not merely names or the separately built site directory.
const verbose = execFileSync(
  "tar",
  ["-tvzf", path.join(release, "ifcx-website.tar.gz")],
  { encoding: "utf8", windowsHide: true, maxBuffer: 10 * 1024 * 1024 },
);
assert.ok(
  verbose
    .trim()
    .split(/\r?\n/)
    .every((line) => ["-", "d"].includes(line[0])),
  "Unexpected archive link/type",
);
for (const name of archiveFiles) safeSitePath(name);
const extracted = await mkdtemp(path.join(tmpdir(), "ifcx-site-verify-"));
try {
  execFileSync(
    "tar",
    ["-xzf", path.join(release, "ifcx-website.tar.gz"), "-C", extracted],
    { windowsHide: true },
  );
  for (const f of [
    ...manifest.files,
    {
      path: "release-manifest.json",
      sha256: sha256(await readFile(path.join(site, "release-manifest.json"))),
    },
  ])
    assert.equal(
      sha256(await readFile(path.join(extracted, ...f.path.split("/")))),
      f.sha256,
      "Archive bytes: " + f.path,
    );
} finally {
  assert.ok(
    path.resolve(extracted).startsWith(path.resolve(tmpdir()) + path.sep),
  );
  assert.ok(path.basename(extracted).startsWith("ifcx-site-verify-"));
  await rm(extracted, { recursive: true, force: true });
}
console.log("ARCHIVE_CONTENTS_VERIFIED");

const sourceBytes = await readFile(path.join(site, "legal/ifcx-source.tar.gz"));
assert.equal(sourceBytes.length, report.source.bytes);
assert.equal(sha256(sourceBytes), report.source.sha256);
assert.equal(
  sha256(await readFile(path.join(release, "ifcx-source.tar.gz"))),
  report.source.sha256,
);
assert.ok(
  (await readFile(path.join(site, "legal/index.html"), "utf8")).includes(
    'href="ifcx-source.tar.gz"',
  ),
);
console.log("SOURCE_DOWNLOAD_VERIFIED");

// Prepared startup is built from the same exact downloadable IFCX reference.
const startup = JSON.parse(
  await readFile(path.join(site, "reference-startup.json"), "utf8"),
);
assert.equal(startup.version, 1);
assert.equal(
  startup.packageSha256,
  sha256(await readFile(path.join(site, "reference-school.ifcx.zip"))),
);
async function preparedBlob(b) {
  assert.equal(
    b.path,
    "/reference/" + startup.packageSha256 + "/" + b.sha256 + ".bin",
  );
  const bytes = await readFile(path.join(site, safeSitePath(b.path.slice(1))));
  assert.equal(bytes.length, b.bytes);
  assert.equal(sha256(bytes), b.sha256);
  const raw = gunzipSync(bytes, { maxOutputLength: b.rawBytes });
  assert.equal(raw.length, b.rawBytes);
  return JSON.parse(raw.toString("utf8"));
}
const preparedProject = await preparedBlob(startup.projection);
assert.deepEqual(
  Object.keys(startup.drawings).sort(),
  Object.keys(preparedProject.cadSources).sort(),
);
for (const [sheet, blob] of Object.entries(startup.drawings)) {
  const source = await preparedBlob(blob);
  const descriptor = preparedProject.cadSources[sheet];
  assert.equal(source.name, descriptor.name);
  assert.equal(source.sha256, descriptor.sha256);
  assert.equal(sha256(Buffer.from(source.data, "base64")), descriptor.sha256);
}
console.log(
  "PREPARED_REFERENCE_VERIFIED",
  Object.keys(startup.drawings).length,
);
