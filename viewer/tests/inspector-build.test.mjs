import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { build } from "vite";

test("the standalone entry bundles without reference assets, WASM or Studios", async () => {
  const { output } = await build({
    root: fileURLToPath(new URL("../", import.meta.url)),
    configFile: false,
    publicDir: false,
    logLevel: "error",
    build: {
      write: false,
      rollupOptions: {
        input: fileURLToPath(new URL("../inspect.html", import.meta.url)),
      },
    },
  });
  assert.ok(output.some((f) => f.fileName === "inspect.html"));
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
  for (const file of output) {
    if (file.type === "chunk") {
      for (const module of Object.keys(file.modules)) {
        assert.doesNotMatch(
          module,
          /\/generated\/|\/studios?\/|\/three\/|\/building\.ts|\.wasm|reference-school/,
        );
      }
    }
  }
});
