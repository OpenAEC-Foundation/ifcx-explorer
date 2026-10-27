import init, { load_project_zip } from "../generated/ifcx_wasm.js";
self.onmessage = async (event: MessageEvent<ArrayBuffer>) => {
  try {
    await init();
    self.postMessage({ json: load_project_zip(new Uint8Array(event.data)) });
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};
