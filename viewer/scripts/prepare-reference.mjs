import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
const root = fileURLToPath(new URL("../../", import.meta.url));
const hash = (b) => createHash("sha256").update(b).digest("hex");
export async function prepareReference(
  output = path.join(root, "viewer/public"),
) {
  const zip = await readFile(
    path.join(root, "examples/reference-school.ifcx.zip"),
  );
  const wasm = await readFile(
    path.join(root, "viewer/generated/ifcx_wasm_bg.wasm"),
  );
  const packageSha256 = hash(zip),
    parserSha256 = hash(wasm);
  const destination = path.join(output, "reference-startup.json");
  const previous = await readFile(destination, "utf8")
    .then(JSON.parse)
    .catch(() => null);
  if (
    previous?.version === 1 &&
    previous.packageSha256 === packageSha256 &&
    previous.parserSha256 === parserSha256
  ) {
    const blobs = [previous.projection, ...Object.values(previous.drawings)];
    const valid = await Promise.all(
      blobs.map(async (b) => {
        const data = await readFile(path.join(output, b.path.slice(1))).catch(
          () => null,
        );
        return (
          b.path.endsWith(".bin") &&
          data &&
          data.length === b.bytes &&
          hash(data) === b.sha256
        );
      }),
    );
    if (valid.every(Boolean)) return previous;
  }
  const { initSync, ProjectSession } = await import(
    "../generated/ifcx_wasm.js"
  );
  initSync({ module: wasm });
  const session = new ProjectSession(zip);
  try {
    const json = session.browser_project(),
      project = JSON.parse(json);
    async function blob(text) {
      const raw = Buffer.from(text);
      const data = gzipSync(raw, { level: 6 });
      const sha256 = hash(data);
      const relative = "reference/" + packageSha256 + "/" + sha256 + ".bin";
      await mkdir(path.dirname(path.join(output, relative)), {
        recursive: true,
      });
      await writeFile(path.join(output, relative), data);
      return {
        path: "/" + relative,
        sha256,
        bytes: data.length,
        rawBytes: raw.length,
      };
    }
    const manifest = {
      version: 1,
      packageSha256,
      parserSha256,
      projection: await blob(json),
      drawings: {},
    };
    for (const sheet of Object.keys(project.cadSources ?? {}).sort())
      manifest.drawings[sheet] = await blob(session.cad_source(sheet));
    await writeFile(destination, JSON.stringify(manifest, null, 2) + "\n");
    return manifest;
  } finally {
    session.free();
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const m = await prepareReference();
  console.log(
    JSON.stringify({
      packageSha256: m.packageSha256,
      projectionBytes: m.projection.bytes,
      drawingBytes: Object.values(m.drawings).reduce((n, b) => n + b.bytes, 0),
      drawings: Object.keys(m.drawings).length,
    }),
  );
}
