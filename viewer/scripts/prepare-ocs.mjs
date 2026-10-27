import { readFile, mkdir, writeFile, rm } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
const vendor = fileURLToPath(new URL("../vendor/ocs/", import.meta.url));
const target = fileURLToPath(new URL("../public/ocs/app/", import.meta.url));
const manifest = JSON.parse(
  await readFile(path.join(vendor, "manifest.json"), "utf8"),
);
const hash = (b) => createHash("sha256").update(b).digest("hex");
for (const entry of [...manifest.files, ...manifest.bridge]) {
  if (
    !/^[A-Za-z0-9_./-]+$/.test(entry.path) ||
    entry.path.split("/").some((p) => !p || p === "." || p === "..")
  )
    throw Error("Invalid vendored CAD path");
  const packed = entry.parts
    ? Buffer.concat(
        await Promise.all(
          entry.parts.map(async (part) => {
            if (
              !/^[A-Za-z0-9_./-]+$/.test(part.path) ||
              part.path.split("/").some((p) => !p || p === "." || p === "..")
            )
              throw Error("Invalid CAD chunk path");
            const chunk = await readFile(path.join(vendor, part.path));
            if (hash(chunk) !== part.sha256)
              throw Error("CAD chunk checksum: " + part.path);
            return chunk;
          }),
        ),
      )
    : await readFile(
        path.join(vendor, entry.path + (entry.packedSha256 ? ".gz" : "")),
      );
  if (entry.packedSha256 && hash(packed) !== entry.packedSha256)
    throw Error("Packed CAD checksum: " + entry.path);
  const raw =
    entry.packedSha256 || entry.parts
      ? gunzipSync(packed, { maxOutputLength: 512 * 1024 * 1024 })
      : packed;
  if (
    hash(raw) !== entry.sha256 ||
    (entry.bytes !== undefined && raw.length !== entry.bytes)
  )
    throw Error("CAD checksum: " + entry.path);
  const out = path.join(target, entry.path);
  await mkdir(path.dirname(out), { recursive: true });
  const existing = await readFile(out).catch(() => null);
  if (!existing || hash(existing) !== entry.sha256) await writeFile(out, raw);
}
for (const retired of [
  "OpenCADStudio-4129fbfd9828b8cb_bg.wasm",
  "OpenCADStudio-4129fbfd9828b8cb.js",
])
  await rm(path.join(target, retired), { force: true });
console.log(
  "Pinned offline native IFCX Studio and Document runtimes verified and prepared.",
);
