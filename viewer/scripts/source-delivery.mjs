import { readFile, lstat } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
const hash = (b) => createHash("sha256").update(b).digest("hex");
export async function sourceInputPaths(root) {
  const paths = [
    "Cargo.lock",
    "viewer/vendor/ocs/manifest.json",
    "viewer/vendor/ocs/native-source/build.json",
    "viewer/vendor/ocs/native-source/ocs.patch",
    "viewer/vendor/ocs/native-source/document.patch",
    "viewer/vendor/ocs/native-source/Cargo.lock",
    "integrations/pins.json",
    "integrations/embedded-receiver.ts",
  ];
  const ocs = JSON.parse(
    await readFile(path.join(root, "viewer/vendor/ocs/manifest.json"), "utf8"),
  );
  for (const f of ocs.bridge) paths.push("viewer/vendor/ocs/" + f.path);
  for (const app of ["calc", "planner", "pile"])
    paths.push(
      `viewer/vendor/studios/${app}.json`,
      `integrations/embedded/${app}.patch`,
    );
  return paths.sort();
}
export async function assertSourceRuntimeBindings(root, components) {
  const json = async (name) =>
    JSON.parse(await readFile(path.join(root, name), "utf8"));
  const digest = async (name) => hash(await readFile(path.join(root, name)));
  const component = (id) => {
    const c = components.find((c) => c.id === id);
    if (!c) throw Error("Missing component " + id);
    return c;
  };
  const pins = await json("integrations/pins.json");
  for (const app of ["calc", "planner", "pile"]) {
    const runtime = await json(`viewer/vendor/studios/${app}.json`),
      c = component(app);
    const patch = await digest(`integrations/embedded/${app}.patch`),
      receiver =
        app === "calc"
          ? null
          : await digest("integrations/embedded-receiver.ts");
    if (
      runtime.commit !== pins[app].commit ||
      c.commit !== runtime.commit ||
      runtime.patchSha256 !== patch ||
      c.patchSha256 !== patch ||
      runtime.receiverSha256 !== receiver ||
      c.receiverSha256 !== receiver ||
      !runtime.locks?.length ||
      JSON.stringify(runtime.locks) !== JSON.stringify(c.locks)
    )
      throw Error("Source/runtime mismatch: " + app);
  }
  const ocs = await json("viewer/vendor/ocs/manifest.json"),
    build = await json("viewer/vendor/ocs/native-source/build.json");
  for (const [id, key, patch] of [
    ["ocs", "studio", "ocs"],
    ["document", "document", "document"],
  ]) {
    const c = component(id),
      digestPatch = await digest(
        `viewer/vendor/ocs/native-source/${patch}.patch`,
      );
    if (
      c.commit !== build[key].commit ||
      c.commit !== ocs.nativeImport?.[key]?.commit ||
      c.patchSha256 !== digestPatch ||
      build[key].patchSha256 !== digestPatch ||
      ocs.nativeImport[key].patchSha256 !== digestPatch
    )
      throw Error("OCS source/runtime mismatch: " + id);
  }
  const lock = await digest("viewer/vendor/ocs/native-source/Cargo.lock");
  if (
    component("ocs").lockSha256 !== lock ||
    lock !== build.lockfileSha256 ||
    lock !== ocs.nativeImport.lockfileSha256
  )
    throw Error("OCS source lock mismatch");
}
export async function sourceDeliveryStatus(root) {
  try {
    const dir = path.join(root, "publication/source-delivery");
    const m = JSON.parse(
      await readFile(path.join(dir, "manifest.json"), "utf8"),
    );
    const expected = await sourceInputPaths(root);
    if (
      m.version !== 1 ||
      JSON.stringify(m.inputs.map((f) => f.path).sort()) !==
        JSON.stringify(expected)
    )
      throw Error("Source input inventory changed");
    for (const f of m.inputs)
      if (hash(await readFile(path.join(root, f.path))) !== f.sha256)
        throw Error("Source input changed: " + f.path);
    for (const id of [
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
    ])
      if (!m.components.some((c) => c.id === id))
        throw Error("Missing source component: " + id);
    if (
      !["inventory", "cargoOffline", "nativeTrees", "npmIntegrity"].every(
        (k) => m.verified?.[k] === true,
      )
    )
      throw Error("Unverified source coverage");
    await assertSourceRuntimeBindings(root, m.components);
    if (!Array.isArray(m.parts) || !m.parts.length)
      throw Error("No source archive");
    const archive = createHash("sha256");
    let size = 0;
    for (let i = 0; i < m.parts.length; i++) {
      const f = m.parts[i];
      if (f.path !== `source.part${String(i).padStart(3, "0")}.gz`)
        throw Error("Invalid source part");
      const filename = path.join(dir, f.path),
        st = await lstat(filename);
      if (!st.isFile() || st.isSymbolicLink())
        throw Error("Invalid source file");
      const part = createHash("sha256");
      for await (const chunk of createReadStream(filename)) {
        archive.update(chunk);
        part.update(chunk);
        size += chunk.length;
      }
      if (part.digest("hex") !== f.sha256)
        throw Error("Source checksum: " + f.path);
    }
    if (archive.digest("hex") !== m.archiveSha256 || size !== m.archiveBytes)
      throw Error("Source archive checksum");
    return { valid: true, manifest: m };
  } catch (e) {
    return { valid: false, reason: e.message };
  }
}
