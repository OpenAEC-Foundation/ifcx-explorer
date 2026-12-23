import { SectionPackage } from "../../generated/inspector/ifcx_inspector_wasm.js";
import { parseFile, type Dict, type Layer } from "./document";

export type Section = {
  index: number;
  start: number;
  count: number;
  header: Dict;
};
type SourceInfo = { id: string; path: string; sections: Section[] };
export type PackageSource = SourceInfo & {
  archive: {
    name: string;
    entrypoint: string;
    bytes: number;
    schemas: number;
    layers: number;
    sections: number;
  };
};

export async function isZip(file: Blob) {
  const magic = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  return magic[0] === 80 && magic[1] === 75 && magic[2] === 3 && magic[3] === 4;
}

// Count the original package just once even after removing or moving a layer.
export function inputBytes(layers: Layer[]) {
  const seen = new Set<PackageSource["archive"]>();
  let total = 0;
  for (const layer of layers) {
    const file = layer.packageSource?.archive;
    if (!file) total += layer.bytes;
    else if (!seen.has(file)) {
      seen.add(file);
      total += file.bytes;
    }
  }
  return total;
}

export function readSections(bytes: Uint8Array, name: string): Layer[] {
  const pkg = new SectionPackage(bytes);
  const result: Layer[] = [];
  try {
    const { entrypoint, schemas, layers } = JSON.parse(pkg.metadata()) as {
      entrypoint: string;
      schemas: SourceInfo[];
      layers: SourceInfo[];
    };
    const archive = {
      name,
      entrypoint,
      bytes: bytes.byteLength,
      layers: layers.length,
      schemas: schemas.length,
      sections: layers.reduce((sum, s) => sum + s.sections.length, 0),
    };
    for (const source of [...schemas, ...layers]) {
      const text = pkg.take_document(result.length);
      const doc = parseFile(text, text.includes('"usd::usdgeom::mesh"'));
      result.push({
        name: source.path.split("/").pop()!,
        doc,
        bytes: new TextEncoder().encode(text).length,
        enabled: true,
        packageSource: { ...source, archive },
      });
    }
    return result;
  } catch (error) {
    for (const layer of result) layer.doc.source.free();
    throw error;
  } finally {
    pkg.free();
  }
}

export function sectionAt(layer: Layer, index: number) {
  return layer.packageSource?.sections.find(
    (s) => index >= s.start && index < s.start + s.count,
  );
}

export function addressLabel(layer: Layer, index: number) {
  const s = sectionAt(layer, index);
  return (
    (s ? `S${s.index} · nodes[${index - s.start}] · ` : "") + `data[${index}]`
  );
}
