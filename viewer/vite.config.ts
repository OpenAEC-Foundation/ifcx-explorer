import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";
import { blueprintInventory } from "./scripts/site-inventory.mjs";
import { sha256 } from "./scripts/site-files.mjs";

export default defineConfig({
  build: {
    copyPublicDir: false,
    rollupOptions: { input: ["index.html", "inspect.html", "beatrix.html"] },
  },
  plugins: [
    {
      name: "inspector-blueprint",
      apply: "build",
      async buildStart() {
        for (const entry of await blueprintInventory(
          fileURLToPath(new URL("../", import.meta.url)),
        )) {
          const source = await readFile(entry.source);
          if (sha256(source) !== entry.sha256)
            throw Error("Invalid Blueprint asset: " + entry.path);
          this.emitFile({ type: "asset", fileName: entry.path, source });
        }
      },
    },
  ],
});
