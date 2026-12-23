import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { build } from "vite";

test("the inspector ships one WASM module and keeps Beatrix and Three separate from the entry chunk", async () => {
  const { output } = await build({
    root: fileURLToPath(new URL("../", import.meta.url)),
    configFile: false,
    publicDir: false,
    logLevel: "error",
    build: {
      write: false,
      rollupOptions: {
        input: fileURLToPath(new URL("../index.html", import.meta.url)),
      },
    },
  });
  assert.ok(output.some((f) => f.fileName === "index.html"));
  assert.equal(
    output.filter(
      (f) =>
        f.fileName.startsWith("assets/openaec-") &&
        f.fileName.endsWith(".ifcx"),
    ).length,
    2,
  );
  assert.ok(
    output.some(
      (f) =>
        f.fileName.startsWith("assets/openaec-2026.52.1-") &&
        f.fileName.endsWith(".ifcx"),
    ),
  );
  assert.equal(
    output.filter((f) => /^assets\/Beatrix-[^/]+\.ifcx$/.test(f.fileName))
      .length,
    1,
  );
  assert.equal(output.filter((f) => f.fileName.endsWith(".zip")).length, 1);
  const wasm = output.filter((f) => f.fileName.endsWith(".wasm"));
  assert.equal(wasm.length, 1);
  assert.match(wasm[0].fileName, /ifcx_inspector_wasm_bg-/);
  const eager = new Set(
    output
      .filter((f) => f.type === "chunk" && f.isEntry)
      .map((f) => f.fileName),
  );
  for (const name of eager) {
    const file = output.find((f) => f.fileName === name);
    if (file?.type === "chunk") for (const dep of file.imports) eager.add(dep);
  }
  for (const file of output) {
    if (file.type === "chunk") {
      for (const module of Object.keys(file.modules)) {
        if (eager.has(file.fileName)) assert.doesNotMatch(module, /\/three\//);
        assert.doesNotMatch(
          module,
          /\/generated\/(?!(?:inspector|beatrix)\/)|\/studios?\/|\/building\.ts|\.wasm|reference-school/,
        );
      }
    }
  }
});
