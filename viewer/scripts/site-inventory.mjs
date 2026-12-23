import { readFile } from "node:fs/promises";
import path from "node:path";
import { sha256, safeSitePath } from "./site-files.mjs";
const json = async (file) => JSON.parse(await readFile(file, "utf8"));
/** Native files are selected by recorded manifests, never by the developer's public directory inventory. */
export async function blueprintInventory(root) {
  const entries = [];
  const add = (source, dest, hash) =>
    entries.push({ source, path: safeSitePath(dest), sha256: hash });
  const blueprint = path.join(root, "viewer/public/blueprint"),
    bm = await json(path.join(blueprint, "source.json"));
  for (const f of bm.files)
    add(
      path.join(blueprint, safeSitePath(f.path)),
      "blueprint/" + f.path,
      f.sha256,
    );
  add(
    path.join(blueprint, "source.json"),
    "blueprint/source.json",
    sha256(await readFile(path.join(blueprint, "source.json"))),
  );
  return entries;
}
export async function siteInventory(root) {
  const entries = await blueprintInventory(root);
  const add = (source, dest, hash) =>
    entries.push({ source, path: safeSitePath(dest), sha256: hash });
  const ocs = await json(path.join(root, "viewer/vendor/ocs/manifest.json"));
  for (const f of [...ocs.files, ...ocs.bridge].filter(
    (f) => !f.path.startsWith("document/") || f.path === "document/LICENSE",
  ))
    add(
      path.join(root, "viewer/public/ocs/app", safeSitePath(f.path)),
      "ocs/app/" + f.path,
      f.sha256,
    );
  for (const app of ["calc", "planner", "pile"]) {
    const m = await json(path.join(root, `viewer/vendor/studios/${app}.json`));
    for (const f of m.files)
      add(
        path.join(root, `viewer/public/studios/${app}`, safeSitePath(f.path)),
        `studios/${app}/` + f.path,
        f.sha256,
      );
  }
  // Historical acceptance reports describe their tested snapshots. Publish the
  // current checked-in package; stageFiles still rejects changes after inventory.
  const reference = path.join(root, "examples/reference-school.ifcx.zip");
  add(
    path.join(root, "examples/reference-school.ifcx.zip"),
    "reference-school.ifcx.zip",
    sha256(await readFile(reference)),
  );
  const catalogEntry = entries.find((f) => f.path === "ocs/app/videos.json");
  if (catalogEntry) {
    const catalog = await readFile(catalogEntry.source);
    if (sha256(catalog) !== catalogEntry.sha256)
      throw Error("Site checksum: videos.json");
    const metadata = await json(
      path.join(root, "publication/assets/source.json"),
    );
    entries.push(
      ...videoThumbnailEntries(JSON.parse(catalog.toString("utf8")), {
        source: path.join(
          root,
          "publication/assets",
          safeSitePath(metadata.path),
        ),
        sha256: metadata.sha256,
      }),
    );
  }
  return entries;
}

export function videoThumbnailEntries(catalog, placeholder) {
  if (
    !Array.isArray(catalog) ||
    !catalog.length ||
    catalog.length > 100 ||
    catalog.some(
      (v) => typeof v.id !== "string" || !/^[A-Za-z0-9_-]{11}$/.test(v.id),
    )
  )
    throw Error("Invalid video catalogue");
  return catalog.map((v) => ({
    ...placeholder,
    path: `ocs/app/video_thumbs/${v.id}.jpg`,
  }));
}
