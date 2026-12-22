import initialize, {
  Source,
  Stack,
} from "../../generated/inspector/ifcx_inspector_wasm.js";
import type { Dict, Layer } from "./document";

export { initialize, Source };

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
    return new Map(flat.map((entry) => [String(entry.path), entry]));
  } finally {
    stack.free();
  }
}
