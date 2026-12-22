import { defineConfig } from "vite";
export default defineConfig({
  worker: { format: "es" },
  build: { rollupOptions: { input: ["index.html", "inspect.html", "beatrix.html"] } },
});
