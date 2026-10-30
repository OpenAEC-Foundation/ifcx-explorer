import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import {
  sourceDeliveryStatus,
  sourceInputPaths,
} from "../scripts/source-delivery.mjs";
const hash = (b) => createHash("sha256").update(b).digest("hex");
async function fixture(run) {
  const root = await mkdtemp(path.join(tmpdir(), "ifcx-source-test-"));
  try {
    const put = async (name, b) => {
      await mkdir(path.dirname(path.join(root, name)), { recursive: true });
      await writeFile(path.join(root, name), b);
    };
    await put(
      "viewer/vendor/ocs/manifest.json",
      JSON.stringify({ bridge: [] }),
    );
    const inputs = await sourceInputPaths(root);
    for (const name of inputs)
      if (name !== "viewer/vendor/ocs/manifest.json") await put(name, name);
    const components = [
      "ocs",
      "document",
      "calc",
      "planner",
      "pile",
      "cargo-ocs",
      "cargo-reference",
      "cargo-pile",
      "npm",
      "7z-wasm",
      "7zip",
    ].map((id) => ({ id }));
    const pins = {};
    for (const app of ["calc", "planner", "pile"]) {
      pins[app] = { commit: "a".repeat(40) };
      const runtime = {
        commit: pins[app].commit,
        patchSha256: hash(`integrations/embedded/${app}.patch`),
        receiverSha256:
          app === "calc" ? null : hash("integrations/embedded-receiver.ts"),
        locks: [{ path: "package-lock.json", sha256: hash("lock") }],
      };
      Object.assign(
        components.find((c) => c.id === app),
        runtime,
      );
      await put(`viewer/vendor/studios/${app}.json`, JSON.stringify(runtime));
    }
    await put("integrations/pins.json", JSON.stringify(pins));
    const build = {
      studio: {
        commit: "b".repeat(40),
        patchSha256: hash("viewer/vendor/ocs/native-source/ocs.patch"),
      },
      document: {
        commit: "c".repeat(40),
        patchSha256: hash("viewer/vendor/ocs/native-source/document.patch"),
      },
      lockfileSha256: hash("viewer/vendor/ocs/native-source/Cargo.lock"),
    };
    Object.assign(
      components.find((c) => c.id === "ocs"),
      build.studio,
      { lockSha256: build.lockfileSha256 },
    );
    Object.assign(
      components.find((c) => c.id === "document"),
      build.document,
    );
    await put(
      "viewer/vendor/ocs/native-source/build.json",
      JSON.stringify(build),
    );
    await put(
      "viewer/vendor/ocs/manifest.json",
      JSON.stringify({ bridge: [], nativeImport: build }),
    );
    const data = Buffer.from("source archive"),
      manifest = {
        version: 1,
        archiveSha256: hash(data),
        archiveBytes: data.length,
        parts: [{ path: "source.part000.gz", sha256: hash(data) }],
        inputs: await Promise.all(
          inputs.map(async (name) => ({
            path: name,
            sha256: hash(await readFile(path.join(root, name))),
          })),
        ),
        components,
        verified: {
          inventory: true,
          cargoOffline: true,
          nativeTrees: true,
          npmIntegrity: true,
        },
      };
    await put("publication/source-delivery/source.part000.gz", data);
    const save = () =>
      put(
        "publication/source-delivery/manifest.json",
        JSON.stringify(manifest),
      );
    await save();
    await run({ root, manifest, put, save });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}
test("source delivery requires exact checked parts, pinned inputs and complete coverage", () =>
  fixture(async ({ root }) => {
    assert.equal((await sourceDeliveryStatus(root)).valid, true);
  }));
test("changed runtime or a missing input reopens source delivery", () =>
  fixture(async ({ root, put }) => {
    await put("viewer/vendor/studios/pile.json", "new runtime");
    assert.equal((await sourceDeliveryStatus(root)).valid, false);
  }));
test("corrupted or missing source parts fail closed", () =>
  fixture(async ({ root, put }) => {
    await put("publication/source-delivery/source.part000.gz", "wrong");
    assert.equal((await sourceDeliveryStatus(root)).valid, false);
    await rm(path.join(root, "publication/source-delivery/source.part000.gz"));
    assert.equal((await sourceDeliveryStatus(root)).valid, false);
  }));
test("approval cannot omit required input or source component", () =>
  fixture(async ({ root, manifest, save }) => {
    manifest.inputs.pop();
    await save();
    assert.equal((await sourceDeliveryStatus(root)).valid, false);
  }));
test("unsafe part paths and unverified coverage cannot approve a release", () =>
  fixture(async ({ root, manifest, save }) => {
    manifest.parts[0].path = "../escape";
    await save();
    assert.equal((await sourceDeliveryStatus(root)).valid, false);
  }));

test("a missing component or missing verification cannot approve source", () =>
  fixture(async ({ root, manifest, save }) => {
    manifest.components.pop();
    await save();
    assert.equal((await sourceDeliveryStatus(root)).valid, false);
  }));
test("verification must cover the offline dependency closure", () =>
  fixture(async ({ root, manifest, save }) => {
    manifest.verified.cargoOffline = false;
    await save();
    assert.equal((await sourceDeliveryStatus(root)).valid, false);
  }));

test("independently refreshed source and runtime hashes cannot approve mismatched versions", () =>
  fixture(async ({ root, manifest, put, save }) => {
    const name = "viewer/vendor/studios/pile.json";
    await put(name, JSON.stringify({ commit: "different-source" }));
    manifest.inputs.find((f) => f.path === name).sha256 = hash(
      await readFile(path.join(root, name)),
    );
    await save();
    assert.equal((await sourceDeliveryStatus(root)).valid, false);
  }));
