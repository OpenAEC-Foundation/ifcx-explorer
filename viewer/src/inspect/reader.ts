import initialize, {
  Source,
  Stack,
} from "../../generated/inspector/ifcx_inspector_wasm.js";
import type { Dict, Layer } from "./document";

export { initialize };

// A mesh is an atomic IFCX field. Keep the heavy arrays in JS for rendering
// and source inspection. The core orders the field handles like any value.
const packed = new WeakMap<Source, Map<string, unknown>>();
export function readModel(raw: Dict) {
  const shapes = new Map<string, unknown>();
  const prefix = crypto.randomUUID();
  const source = new Source(
    JSON.stringify(raw, (key, v) => {
      if (key !== "usd::usdgeom::mesh") return v;
      const token = prefix + ":" + shapes.size;
      shapes.set(token, v);
      return token;
    }),
  );
  packed.set(source, shapes);
  return source;
}
export { Source };

export function compose(layers: readonly Layer[]) {
  const stack = new Stack();
  try {
    let count = 0;
    for (const layer of layers) {
      if (!layer.enabled) continue;
      count += layer.doc.data.length;
      if (count > 100000) throw Error("limit");
      stack.push(layer.doc.source);
    }
    const flat = JSON.parse(stack.compose()) as Dict[];
    for (const layer of layers) {
      if (!layer.enabled) continue;
      const shapes = packed.get(layer.doc.source);
      if (!shapes) continue;
      for (const entry of flat) {
        const attrs = entry.attributes as Dict | undefined;
        const handle = attrs?.["usd::usdgeom::mesh"];
        if (attrs && typeof handle === "string" && shapes.has(handle))
          attrs["usd::usdgeom::mesh"] = shapes.get(handle);
      }
    }
    return new Map(flat.map((entry) => [String(entry.path), entry]));
  } finally {
    stack.free();
  }
}
