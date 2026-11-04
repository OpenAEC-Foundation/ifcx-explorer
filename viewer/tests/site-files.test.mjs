import { test } from "node:test";
import assert from "node:assert/strict";
import {
  mkdtemp,
  writeFile,
  readFile,
  mkdir,
  rm,
  symlink,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { stageFiles, publicationBlockers } from "../scripts/site-files.mjs";
const hash = (b) => createHash("sha256").update(b).digest("hex");
async function fixture(run) {
  const base = await mkdtemp(path.join(tmpdir(), "ifcx-site-"));
  try {
    await run(base);
  } finally {
    assert.ok(base.startsWith(path.resolve(tmpdir()) + path.sep));
    await rm(base, { recursive: true, force: true });
  }
}
test("staging copies exact declared bytes and excludes unrelated private/stale files", () =>
  fixture(async (base) => {
    const source = path.join(base, "source"),
      target = path.join(base, "site");
    await mkdir(source);
    await writeFile(path.join(source, "app.js"), "app");
    await writeFile(path.join(source, "private.dwg"), "private");
    await stageFiles(
      [
        {
          source: path.join(source, "app.js"),
          path: "ocs/app.js",
          sha256: hash("app"),
        },
      ],
      target,
    );
    assert.equal(
      await readFile(path.join(target, "ocs/app.js"), "utf8"),
      "app",
    );
    await assert.rejects(readFile(path.join(target, "private.dwg")));
  }));
test("tampered or unsafe entries fail before a partially staged website is created", () =>
  fixture(async (base) => {
    const source = path.join(base, "app.js"),
      target = path.join(base, "site");
    await writeFile(source, "tampered");
    await assert.rejects(
      stageFiles(
        [{ source, path: "app.js", sha256: hash("original") }],
        target,
      ),
      /checksum/i,
    );
    await assert.rejects(readFile(path.join(target, "app.js")));
    for (const name of [
      "../escape.js",
      "/escape.js",
      "a/../escape.js",
      "a\\b.js",
      "C:/escape.js",
    ]) {
      await assert.rejects(
        stageFiles([{ source, path: name, sha256: hash("tampered") }], target),
        /path/i,
      );
    }
  }));
test("release approval remains blocked until every recorded gate has evidence", () => {
  assert.deepEqual(
    publicationBlockers({
      gates: [{ id: "calc-license", resolved: false, evidence: "" }],
    }),
    ["calc-license"],
  );
  assert.deepEqual(
    publicationBlockers({
      gates: [{ id: "calc-license", resolved: true, evidence: "" }],
    }),
    ["calc-license"],
  );
  assert.deepEqual(
    publicationBlockers({
      gates: [
        {
          id: "calc-license",
          resolved: true,
          evidence: "Upstream licence text and exact commit recorded",
        },
      ],
    }),
    [],
  );
  assert.throws(() => publicationBlockers({ gates: [] }), /gate/i);
});

test("production inventory omits undeclared runtimes and private archive files", () =>
  fixture(async (base) => {
    const { siteInventory } = await import("../scripts/site-inventory.mjs");
    const put = async (name, bytes) => {
      const f = path.join(base, name);
      await mkdir(path.dirname(f), { recursive: true });
      await writeFile(f, bytes);
    };
    const native = { path: "app.js", sha256: hash("native") };
    await put("viewer/public/blueprint/font.woff", "font");
    await put(
      "viewer/public/blueprint/source.json",
      JSON.stringify({ files: [{ path: "font.woff", sha256: hash("font") }] }),
    );
    await put(
      "viewer/vendor/ocs/manifest.json",
      JSON.stringify({ files: [native, { path: "document/browser_bg.wasm", sha256: hash("legacy") }], bridge: [] }),
    );
    await put("viewer/public/ocs/app/app.js", "native");
    await put("viewer/public/ocs/app/retired248MB.wasm", "retired");
    await put("viewer/public/private.dwg", "private");
    for (const app of ["calc", "planner", "pile"]) {
      await put(
        `viewer/vendor/studios/${app}.json`,
        JSON.stringify({ files: [native] }),
      );
      await put(`viewer/public/studios/${app}/app.js`, "native");
    }
    await put("examples/reference-school.ifcx.zip", "curated");
    await put("examples/archives/private.zip", "private");
    await put(
      "docs/reference/native-linked-selection-verification.json",
      JSON.stringify({ referencePackageSha256: hash("historical package") }),
    );
    const entries = await siteInventory(base);
    assert.deepEqual(entries.map((e) => e.path).sort(), [
      "blueprint/font.woff",
      "blueprint/source.json",
      "ocs/app/app.js",
      "reference-school.ifcx.zip",
      "studios/calc/app.js",
      "studios/pile/app.js",
      "studios/planner/app.js",
    ]);
    assert.equal(entries.find(e => e.path === "reference-school.ifcx.zip").sha256,hash("curated"));
    await stageFiles(entries, path.join(base, "site"));
    await put("examples/reference-school.ifcx.zip", "changed after inventory");
    await assert.rejects(stageFiles(entries,path.join(base,"changed-site")),/Site checksum: reference-school.ifcx.zip/);

  }));
test("an existing but incomplete Calc licence cannot make release ready", () =>
  fixture(async (base) => {
    const { publicationStatus } = await import("../scripts/site-files.mjs");
    await mkdir(path.join(base, "publication"));
    await mkdir(path.join(base, "viewer/vendor/studios"), { recursive: true });
    await writeFile(
      path.join(base, "publication/release-gates.json"),
      JSON.stringify({
        gates: [
          { id: "calc-license", resolved: true, evidence: "review" },
          {
            id: "corresponding-source",
            resolved: true,
            evidence: "public source",
          },
        ],
      }),
    );
    await writeFile(
      path.join(base, "viewer/vendor/studios/calc-LICENSE"),
      "MIT",
    );
    assert.deepEqual((await publicationStatus(base)).blockers, [
      "calc-license",
      "corresponding-source",
    ]);
  }));

test("owned output checks reject directory junctions before cleanup", () =>
  fixture(async (base) => {
    const { assertOwnedOutput } = await import("../scripts/site-files.mjs");
    const owned = path.join(base, "owned"),
      external = path.join(base, "external");
    await mkdir(owned);
    await mkdir(external);
    await writeFile(path.join(external, "keep"), "keep");
    await symlink(external, path.join(owned, "release"), "junction");
    await assert.rejects(
      assertOwnedOutput(owned, path.join(owned, "release")),
      /symlink|junction|outside/i,
    );
    assert.equal(await readFile(path.join(external, "keep"), "utf8"), "keep");
    await assert.rejects(assertOwnedOutput(owned, external), /outside/i);
  }));

test("OCS tutorial entries get local placeholder files so native fallback never needs YouTube thumbnails", async () => {
  const { videoThumbnailEntries } = await import(
    "../scripts/site-inventory.mjs"
  );
  const placeholder = { source: "/icon.png", sha256: hash("png") };
  assert.deepEqual(
    videoThumbnailEntries([{ id: "QFDMSRNrZOU", title: "Guide" }], placeholder),
    [{ ...placeholder, path: "ocs/app/video_thumbs/QFDMSRNrZOU.jpg" }],
  );
  assert.throws(
    () =>
      videoThumbnailEntries([{ id: "../escape", title: "Guide" }], placeholder),
    /video/i,
  );
});

test("Calc publication requires the exact attributed notice, not just MIT keyword fragments", () =>
  fixture(async (base) => {
    const { publicationStatus } = await import("../scripts/site-files.mjs");
    const vendor = path.join(base, "viewer/vendor/studios");
    await mkdir(vendor, { recursive: true });
    await mkdir(path.join(base, "publication"));
    const text = await readFile(
        new URL("../../integrations/licenses/calc/LICENSE", import.meta.url),
      ),
      origin = Buffer.from(
        JSON.stringify({
          spdx: "MIT",
          copyright: "Copyright (c) 2026 OpenAEC Foundation and contributors",
          copyrightConfirmedByMaintainer: true,
          source: { commit: "a".repeat(40) },
          noticeSha256: hash(text),
        }),
      );
    await writeFile(path.join(vendor, "calc-LICENSE"), text);
    await writeFile(path.join(vendor, "calc-license-origin.json"), origin);
    await writeFile(
      path.join(vendor, "calc.json"),
      JSON.stringify({
        commit: "a".repeat(40),
        license: "calc-LICENSE",
        licenseTextAvailable: true,
        licenseSha256: hash(text),
        licenseProvenance: "calc-license-origin.json",
        licenseProvenanceSha256: hash(origin),
      }),
    );
    await writeFile(
      path.join(base, "publication/release-gates.json"),
      JSON.stringify({
        gates: [
          {
            id: "calc-license",
            resolved: true,
            evidence:
              "Maintainer-confirmed copyright and existing MIT declaration",
          },
          { id: "corresponding-source", resolved: false, evidence: "" },
        ],
      }),
    );
    assert.deepEqual((await publicationStatus(base)).blockers, [
      "corresponding-source",
    ]);
    await writeFile(
      path.join(vendor, "calc-LICENSE"),
      text.toString() + "tampered",
    );
    assert.ok(
      (await publicationStatus(base)).blockers.includes("calc-license"),
    );
  }));
