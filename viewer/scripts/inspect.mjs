import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import "./prepare-inspector.mjs";
import "./prepare-hello-wall.mjs";

const server = await createServer({
  root: fileURLToPath(new URL("../", import.meta.url)),
  configFile: false,
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { host: "127.0.0.1", port: 5173, strictPort: true, open: false },
});
await server.listen();
console.log("http://127.0.0.1:5173/");
