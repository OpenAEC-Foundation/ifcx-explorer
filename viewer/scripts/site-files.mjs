import { readFile, lstat, mkdir, writeFile, realpath } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
export const sha256 = (bytes) =>
  createHash("sha256").update(bytes).digest("hex");
export function safeSitePath(name) {
  if (
    typeof name !== "string" ||
    !name ||
    name.includes("\\") ||
    name.includes(":") ||
    name.startsWith("/") ||
    name.split("/").some((p) => !p || p === "." || p === "..")
  )
    throw Error("Unsafe site path: " + name);
  return name;
}
/** Validate all entries before writing; an unrelated public directory is never recursively copied. */
export async function stageFiles(entries, target) {
  const validated = [],
    seen = new Set();
  for (const entry of entries) {
    const name = safeSitePath(entry.path),
      key = name.toLowerCase();
    if (seen.has(key)) throw Error("Duplicate site path: " + name);
    seen.add(key);
    const stat = await lstat(entry.source);
    if (!stat.isFile() || stat.isSymbolicLink())
      throw Error("Invalid site source file: " + name);
    const bytes = await readFile(entry.source);
    if (!/^[a-f0-9]{64}$/.test(entry.sha256) || sha256(bytes) !== entry.sha256)
      throw Error("Site checksum: " + name);
    validated.push({ name, bytes });
  }
  try {
    await lstat(target);
    throw Error("Staging target already exists");
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
  for (const { name, bytes } of validated) {
    const dest = path.join(target, ...name.split("/"));
    await mkdir(path.dirname(dest), { recursive: true });
    await writeFile(dest, bytes);
  }
  return validated.map(({ name, bytes }) => ({
    path: name,
    bytes: bytes.length,
    sha256: sha256(bytes),
  }));
}
export function publicationBlockers(status) {
  if (
    !Array.isArray(status?.gates) ||
    !status.gates.length ||
    status.gates.some((g) => typeof g.id !== "string" || !g.id)
  )
    throw Error("Missing publication gates");
  return status.gates
    .filter(
      (g) =>
        g.resolved !== true ||
        typeof g.evidence !== "string" ||
        !g.evidence.trim(),
    )
    .map((g) => g.id);
}

export async function publicationStatus(root) {
  const status = JSON.parse(
    await readFile(path.join(root, "publication/release-gates.json"), "utf8"),
  );
  const ids = status.gates?.map((g) => g.id);
  if (
    !Array.isArray(ids) ||
    new Set(ids).size !== ids.length ||
    !["calc-license", "corresponding-source"].every((id) => ids.includes(id))
  )
    throw Error("Required publication gates missing or duplicated");
  const blockers = publicationBlockers(status);
  const licence = await readFile(
    path.join(root, "viewer/vendor/studios/calc-LICENSE"),
    "utf8",
  ).catch(() => "");
  if (
    ![
      "Copyright",
      "Permission is hereby granted",
      "THE SOFTWARE IS PROVIDED",
    ].every((s) => licence.includes(s)) &&
    !blockers.includes("calc-license")
  )
    blockers.push("calc-license");
  return { status, blockers };
}

export async function assertOwnedOutput(parent, output) {
  const base = await realpath(parent),
    candidate = path.resolve(output);
  const relative = path.relative(path.resolve(parent), candidate);
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative))
    throw Error("Output outside owned directory");
  const info = await lstat(candidate).catch((e) => {
    if (e.code !== "ENOENT") throw e;
    return null;
  });
  if (info?.isSymbolicLink())
    throw Error("Output symlink or junction is not allowed");
  const resolved = info
    ? await realpath(candidate)
    : path.join(
        await realpath(path.dirname(candidate)),
        path.basename(candidate),
      );
  const realRelative = path.relative(base, resolved);
  if (
    !realRelative ||
    realRelative.startsWith("..") ||
    path.isAbsolute(realRelative)
  )
    throw Error("Output resolves outside owned directory");
  return candidate;
}
