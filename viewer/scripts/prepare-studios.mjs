import { readFile, writeFile, mkdir, readdir, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { createHash } from "node:crypto";
const root = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "../..",
  ),
  vendor = path.join(root, "viewer/vendor/studios"),
  target = path.join(root, "viewer/public/studios");
const hash = (b) => createHash("sha256").update(b).digest("hex");
for (const app of ["calc", "planner", "pile"]) {
  const manifest = JSON.parse(
    await readFile(path.join(vendor, app + ".json"), "utf8"),
  );
  const parts = await Promise.all(
    manifest.parts.map(async (part) => {
      if (!/^[a-z]+\.part\d+\.gz$/.test(part.path))
        throw Error("Unsafe Studio part");
      const b = await readFile(path.join(vendor, part.path));
      if (hash(b) !== part.sha256)
        throw Error("Studio part checksum: " + part.path);
      return b;
    }),
  );
  const packed = Buffer.concat(parts);
  if (hash(packed) !== manifest.packedSha256)
    throw Error("Studio archive checksum: " + app);
  const entries = JSON.parse(
    gunzipSync(packed, { maxOutputLength: 512 * 1024 * 1024 }).toString("utf8"),
  );
  const expected = new Map(manifest.files.map((f) => [f.path, f])),
    validated = [];
  if (entries.length !== expected.size)
    throw Error("Studio inventory mismatch");
  for (const f of entries) {
    const record = expected.get(f.path);
    if (
      typeof f.path !== "string" ||
      f.path.includes("\\") ||
      f.path.includes(":") ||
      f.path.startsWith("/") ||
      f.path.split("/").some((p) => !p || p === "." || p === "..") ||
      !record
    )
      throw Error("Unsafe Studio path");
    const b = Buffer.from(f.data, "base64");
    if (hash(b) !== record.sha256 || b.length !== record.bytes)
      throw Error("Studio file checksum: " + f.path);
    expected.delete(f.path);
    validated.push([f.path, b]);
  }
  const appTarget = path.join(target, app);
  await mkdir(appTarget, { recursive: true });
  const allowed = new Set(validated.map(([name]) => name));
  async function prune(dir, prefix = "") {
    for (const item of await readdir(dir, { withFileTypes: true })) {
      const rel = prefix + item.name,
        absolute = path.join(dir, item.name);
      if (!absolute.startsWith(appTarget + path.sep))
        throw Error("Unsafe Studio cleanup");
      if (item.isDirectory()) await prune(absolute, rel + "/");
      else if (!allowed.has(rel)) await rm(absolute);
    }
  }
  await prune(appTarget);
  for (const [name, b] of validated) {
    const dest = path.join(target, app, name);
    await mkdir(path.dirname(dest), { recursive: true });
    const prior = await readFile(dest).catch(() => null);
    if (!prior || hash(prior) !== hash(b)) await writeFile(dest, b);
  }
  console.log("Prepared pinned Studio", app, validated.length);
}
