import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { publicationStatus } from "./site-files.mjs";
const root = fileURLToPath(new URL("../../", import.meta.url));
const { status, blockers: blocked } = await publicationStatus(root);
if (blocked.length) {
  console.error("PUBLIC RELEASE BLOCKED: " + blocked.join(", "));
  for (const g of status.gates.filter((g) => blocked.includes(g.id)))
    console.error(g.action);
  process.exitCode = 1;
} else
  console.log(
    "Recorded publication gates resolved; run native HTTPS acceptance checks before switching public DNS.",
  );
