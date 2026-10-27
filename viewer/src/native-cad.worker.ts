self.onmessage = async (
  event: MessageEvent<{ name: string; bytes: Uint8Array }>,
) => {
  try {
    const url = new URL("/ocs/app/document/browser.js", self.location.origin).href;
    const api = await import(/* @vite-ignore */ url);
    await api.default({ module_or_path: "/ocs/app/document/browser_bg.wasm" });
    const capability = JSON.parse(api.conversion_capabilities());
    if (
      capability.ifccad?.backend !== "opencaddocument" ||
      capability.ifccad?.directIfcxPreview !== true
    )
      throw Error("Document-runtime ondersteunt de native IFCX-route niet.");
    const r = JSON.parse(api.open_ifccad(event.data.name, event.data.bytes));
    self.postMessage({
      validation: r.validation,
      failure: r.failure,
      preview: r.preview,
    });
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};
