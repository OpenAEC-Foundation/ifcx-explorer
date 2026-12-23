// Only for the local inspector. Keep these educational IFC5 alpha examples
// byte-for-byte identical to buildingSMART/IFC5-development at 1a63082.
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import path from "node:path";

const repo =
  process.env.IFC5_REPO ||
  fileURLToPath(new URL("../../../IFC5-development/", import.meta.url));
const dir = path.join(repo, "examples", "Hello Wall");
const destination = new URL("../generated/hello-wall/", import.meta.url);
const manifest = new URL("../src/inspect/hello-wall.json", import.meta.url);
const { files: samples } = JSON.parse(await readFile(manifest, "utf8"));
async function prepare() {
  const files = [];
  for (const { name, integrity } of samples) {
    const bytes = await readFile(path.join(dir, name));
    if (
      "sha256-" + createHash("sha256").update(bytes).digest("base64") !==
      integrity
    )
      throw Error("Unexpected Hello Wall revision");
    files.push({ name, bytes });
  }
  await mkdir(destination, { recursive: true });
  for (const { name, bytes } of files)
    await writeFile(new URL(name, destination), bytes);
}
try {
  await prepare();
} catch (error) {
  console.warn("Optional Hello Wall example unavailable:", error.message);
}
