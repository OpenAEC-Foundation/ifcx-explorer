import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";
import { createServer } from "vite";
import "./prepare-inspector.mjs";
import "./prepare-hello-wall.mjs";

const server = await createServer({
  root: fileURLToPath(new URL("../", import.meta.url)),
  configFile: false,
  define: {
    "import.meta.env.INSPECT_ONLY": ![
      "generated/ifcx_wasm.js",
      "generated/ifcx_wasm_bg.wasm",
      "public/reference-school.ifcx.zip",
    ].every((file) => existsSync(new URL("../" + file, import.meta.url))),
  },
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { host: "127.0.0.1", port: 5173, strictPort: true, open: false },
});
await server.listen();
console.log("http://127.0.0.1:5173/");
