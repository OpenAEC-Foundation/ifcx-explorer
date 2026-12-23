import catalog from "../../generated/beatrix/index.json";
import { parseFile, type Layer } from "./document";
import { readSections } from "./sections";

export async function readUpload(file: Blob, name: string): Promise<Layer[]> {
  if (file.size === catalog.bytes) {
    try {
      return await readBeatrix(file);
    } catch (e) {
      if (!(e instanceof Error && e.message === "package")) throw e;
    }
  }
  return readSections(new Uint8Array(await file.arrayBuffer()), name);
}

export const sectionsUrl = new URL(
  "../../generated/beatrix/Beatrix.ifcx",
  import.meta.url,
);
export const packageUrl = new URL(
  "../../generated/beatrix/beatrix.ifcx.zip",
  import.meta.url,
);

// Only the generated example has a trusted index. Never unpack arbitrary
// filenames, directory entries or sizes supplied by an uploaded ZIP.
export async function readBeatrix(file: Blob): Promise<Layer[]> {
  const index = catalog;
  if (file.size !== index.bytes) throw Error("package");
  const hash = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  if (
    Array.from(new Uint8Array(hash), (n) =>
      n.toString(16).padStart(2, "0"),
    ).join("") !== index.sha256
  )
    throw Error("package");
  const layers: Layer[] = [];
  for (const [name, { offset, size, raw }] of Object.entries(index.entries)) {
    if (name === "manifest.json") continue;
    const stream = file
      .slice(offset, offset + size)
      .stream()
      .pipeThrough(new DecompressionStream("deflate-raw"));
    const bytes = await new Response(stream).arrayBuffer();
    if (bytes.byteLength !== raw) throw Error("package");
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    layers.push({
      name: name.split("/").pop()!,
      doc: parseFile(text, name === "model.ifcx"),
      bytes: size,
      enabled: true,
      indexedExample: true,
    });
  }
  return layers;
}
