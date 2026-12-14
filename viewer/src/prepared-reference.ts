export type PreparedBlob = {
  path: string;
  sha256: string;
  bytes: number;
  rawBytes: number;
};
export type PreparedManifest = {
  version: 1;
  packageSha256: string;
  parserSha256: string;
  projection: PreparedBlob;
  drawings: Record<string, PreparedBlob>;
};
const hex = /^[a-f0-9]{64}$/;
export function readPreparedManifest(value: any): PreparedManifest {
  if (
    !value ||
    value.version !== 1 ||
    !hex.test(value.packageSha256) ||
    !hex.test(value.parserSha256) ||
    !value.drawings ||
    typeof value.drawings !== "object" ||
    Array.isArray(value.drawings)
  )
    throw Error("Invalid prepared reference manifest");
  const prefix = "/reference/" + value.packageSha256 + "/";
  for (const b of [
    value.projection,
    ...Object.values(value.drawings),
  ] as any[]) {
    if (
      !b ||
      !hex.test(b.sha256) ||
      b.path !== prefix + b.sha256 + ".bin" ||
      !Number.isSafeInteger(b.bytes) ||
      b.bytes < 1 ||
      b.bytes > 64 * 1024 * 1024 ||
      !Number.isSafeInteger(b.rawBytes) ||
      b.rawBytes < 1 ||
      b.rawBytes > 256 * 1024 * 1024
    )
      throw Error("Invalid prepared reference blob");
  }
  if (Object.keys(value.drawings).length > 64)
    throw Error("Too many prepared drawings");
  return value;
}
async function bounded(
  response: Response,
  limit: number,
  exactSize = false,
): Promise<Uint8Array<ArrayBuffer>> {
  if (!response.ok) throw Error("Prepared reference HTTP " + response.status);
  if (!response.body) throw Error("Prepared reference has no body");
  const reader = response.body.getReader();
  // Prepared assets declare their exact length. Copy each chunk directly into
  // the final buffer, including the much larger decompressed projection.
  const buffer = exactSize ? new Uint8Array(limit) : undefined;
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (size + value.length > limit)
        throw Error("Prepared reference size limit exceeded");
      if (buffer) buffer.set(value, size);
      else chunks.push(value);
      size += value.length;
    }
  } finally {
    await reader.cancel();
  }
  if (buffer) return buffer.subarray(0, size);
  const result = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) {
    result.set(c, offset);
    offset += c.length;
  }
  return result;
}
export async function readPreparedBlob(
  blob: PreparedBlob,
  fetcher: typeof fetch = fetch,
): Promise<string> {
  const compressed = await bounded(await fetcher(blob.path), blob.bytes, true);
  if (compressed.length !== blob.bytes)
    throw Error("Prepared reference size mismatch");
  const digest = Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", compressed)),
    (n) => n.toString(16).padStart(2, "0"),
  ).join("");
  if (digest !== blob.sha256) throw Error("Prepared reference hash mismatch");
  const stream = new Blob([compressed as BlobPart])
    .stream()
    .pipeThrough(new DecompressionStream("gzip"));
  const raw = await bounded(new Response(stream), blob.rawBytes, true);
  if (raw.length !== blob.rawBytes)
    throw Error("Prepared reference expanded size mismatch");
  return new TextDecoder("utf-8", { fatal: true }).decode(raw);
}

/** Exceptional recovery only: retain the same package identity as the prepared model. */
export async function readReferenceZip(
  expectedSha: string,
  fetcher: typeof fetch = fetch,
): Promise<Uint8Array<ArrayBuffer>> {
  const bytes = await bounded(
    await fetcher("/reference-school.ifcx.zip"),
    64 * 1024 * 1024,
  );
  const actual = Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    (n) => n.toString(16).padStart(2, "0"),
  ).join("");
  if (actual !== expectedSha) throw Error("Reference ZIP hash mismatch");
  return bytes;
}
