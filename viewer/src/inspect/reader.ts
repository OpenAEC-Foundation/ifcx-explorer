import { parseFile, type Composer, type Dict, type Document } from "./document";

// This opt-in adapter stays out of the standalone production bundle.
export const useCore =
  import.meta.env.DEV &&
  new URLSearchParams(location.search).get("reader") === "wasm";
const sources = new WeakMap<Document, string>();
export function readSource(text: string) {
  const doc = parseFile(text);
  if (useCore) sources.set(doc, text);
  return doc;
}

export async function loadCore(): Promise<Composer> {
  const url = "/generated/inspector/ifcx_inspector_wasm.js";
  const core: {
    default: () => Promise<unknown>;
    composeLayers: (layers: string[]) => string;
  } = await import(/* @vite-ignore */ url);
  await core.default();
  return (layers) => {
    const inputs = layers.map((layer) => {
      const text = sources.get(layer.doc);
      if (text === undefined) throw Error("coreMismatch");
      return text;
    });
    let flat: Dict[];
    try {
      flat = JSON.parse(core.composeLayers(inputs));
    } catch (err) {
      throw Error("ifcx-core · " + String(err));
    }
    return new Map(flat.map((entry) => [String(entry.path), entry]));
  };
}
