import catalog from "../../generated/beatrix/index.json";
import { schemaDefinitions } from "./schema-source";

export const packageUrl = new URL(
  "../../generated/beatrix/beatrix.ifcx.zip",
  import.meta.url,
);

// Only the generated example has a trusted index. Never unpack arbitrary
// filenames, directory entries or sizes supplied by an uploaded ZIP.
export async function readBeatrix(file: Blob) {
  if (file.size !== catalog.bytes) throw Error("package");
  const hash = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  if (
    Array.from(new Uint8Array(hash), (n) =>
      n.toString(16).padStart(2, "0"),
    ).join("") !== catalog.sha256
  )
    throw Error("package");
  async function read(name: keyof typeof catalog.entries) {
    const { offset, size, raw } = catalog.entries[name];
    const stream = file
      .slice(offset, offset + size)
      .stream()
      .pipeThrough(new DecompressionStream("deflate-raw"));
    const bytes = await new Response(stream).arrayBuffer();
    if (bytes.byteLength !== raw) throw Error("package");
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  }
  const definitions = schemaDefinitions(
    JSON.parse(await read("schemas/openaec.ifcx")),
    "2026.52.1",
  );
  return {
    text: await read("project.ifcx"),
    library: { "2026.52.1": definitions },
  };
}
