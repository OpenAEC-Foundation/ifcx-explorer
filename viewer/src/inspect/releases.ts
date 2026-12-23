import {
  type Dict,
  type Layer,
  type Libraries,
  releaseVersion,
  requiredVersion,
  schemaImports,
  schemaUri,
} from "./document";

import { bundled } from "./bundled";
import { repository, schemaDefinitions, maxSchemaBytes } from "./schema-source";
export const bundledVersions = [...bundled.keys()];

// Never fetch a URL supplied by a project. Only a validated release number
// is used to construct the two public GitHub requests.
async function readJson(url: URL | string, signal: AbortSignal, limit: number) {
  const response = await fetch(url, {
    signal,
    credentials: "omit",
    referrerPolicy: "no-referrer",
    redirect: "error",
  });
  if (!response.ok || !response.body) throw Error("unavailable");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    limit -= value.length;
    if (limit < 0) {
      await reader.cancel();
      throw Error("size");
    }
    text += decoder.decode(value, { stream: true });
  }
  return JSON.parse(text + decoder.decode());
}

export async function fetchRelease(
  version: string,
  preferBundled = true,
): Promise<Dict> {
  const uri = schemaUri(version);
  if (releaseVersion(uri) !== version) throw Error("version");
  const signal = AbortSignal.timeout(10000);
  const maxBytes = maxSchemaBytes;
  const local = preferBundled && bundled.get(version);
  let raw;
  if (local) {
    raw = await readJson(local, signal, maxBytes);
  } else {
    // GitHub's release download redirects do not support CORS. Reproduce the
    // compact release from its tag as in ifcx-schema/scripts/harmonize.py.
    // Accept the result only if the published release digest matches exactly.
    const tag = "v" + version;
    const metadata = await readJson(
      `https://api.github.com/repos/${repository}/releases/tags/${tag}`,
      signal,
      512 * 1024,
    );
    const asset = metadata.assets?.find(
      (a: Dict) => a.name === "openaec.ifcx" && a.browser_download_url === uri,
    );
    if (metadata.tag_name !== tag || !asset?.digest || asset.size > maxBytes)
      throw Error("metadata");
    raw = await readJson(
      `https://raw.githubusercontent.com/${repository}/${tag}/schemas/openaec.ifcx`,
      signal,
      maxBytes,
    );
    Object.assign(raw.header, {
      id: uri,
      dataVersion: version,
      ...("openaecSchema" in raw.header ? { openaecSchema: version } : {}),
    });
    const bytes = new TextEncoder().encode(JSON.stringify(raw) + "\n");
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
    const hex = Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join(
      "",
    );
    if (asset.digest !== "sha256:" + hex) throw Error("digest");
  }
  return schemaDefinitions(raw, version);
}

const cache = new Map<string, Promise<Dict>>();
export async function loadSchemas(
  layers: readonly Layer[],
  local: Libraries = {},
): Promise<Libraries> {
  const versions = new Set(
    layers
      .flatMap((l) => schemaImports(l.doc))
      .map(requiredVersion)
      .filter((v): v is string => !!v),
  );
  const result: Libraries = { ...local };
  let remote = 0;
  await Promise.all(
    [...versions].map(async (version) => {
      if (result[version]) return;
      if (!bundled.has(version) && ++remote > 4) return;
      let task = cache.get(version);
      if (!task) {
        task = fetchRelease(version);
        if (cache.size >= 8) cache.delete(cache.keys().next().value!);
        cache.set(version, task);
      }
      try {
        result[version] = await task;
      } catch {
        // Keep the project readable and let composition report missing imports.
        if (cache.get(version) === task) cache.delete(version);
      }
    }),
  );
  return result;
}
