import { readFileSync } from "node:fs";
import { initSync } from "../generated/inspector/ifcx_inspector_wasm.js";

initSync({
  module: readFileSync(
    new URL(
      "../generated/inspector/ifcx_inspector_wasm_bg.wasm",
      import.meta.url,
    ),
  ),
});
