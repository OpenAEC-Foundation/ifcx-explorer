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
const samples = [
  [
    "hello-wall.ifcx",
    "4294362c0bd17f27af2c53e68c3f2bffd86f2d71f1b1b5d08b3d86fc8de6332b",
  ],
  [
    "hello-wall-add-specific-fire-rating.ifcx",
    "cc18df602ef4e43153ee4dc86760903072177741fde7d8db1a9381d5360993e6",
  ],
];
async function prepare() {
  const files = [];
  for (const [name, hash] of samples) {
    const bytes = await readFile(path.join(dir, name));
    if (createHash("sha256").update(bytes).digest("hex") !== hash)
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
