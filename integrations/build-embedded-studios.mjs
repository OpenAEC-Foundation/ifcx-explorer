import { calcLicenseNotice, writeCalcLicense } from "./calc-license.mjs";
import { assertStudioSource } from "./studio-source-check.mjs";
import { readFile, writeFile, mkdir, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { gzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const pins = JSON.parse(
  await readFile(path.join(root, "integrations/pins.json"), "utf8"),
);
const hash = (b) => createHash("sha256").update(b).digest("hex");
const vendor = path.join(root, "viewer/vendor/studios");
await mkdir(vendor, { recursive: true });
const manifestFile = path.join(vendor, "manifest.json");
let manifest = await readFile(manifestFile, "utf8")
  .then(JSON.parse)
  .catch(() => ({ version: 1, apps: {} }));
const selected = process.argv[2]
  ? [process.argv[2]]
  : ["calc", "planner", "pile"];
for (const app of selected) {
  const pin = pins[app];
  if (!pin) throw Error("Unknown app");
  const source = path.join(
      root,
      process.env.IFCX_STUDIO_SOURCE_ROOT ?? ".studio-dev/embedded-sources",
      app,
    ),
    appRoot = path.resolve(source, pin.appPath);
  const head = execFileSync("git", ["rev-parse", "HEAD"], {
    cwd: source,
    encoding: "utf8",
  }).trim();
  if (head !== pin.commit) throw Error("Unpinned source " + app);
  const calcNotice =
    app === "calc"
      ? await calcLicenseNotice(root, source, pin.commit)
      : undefined;
  {
    const patch = path.join(root, "integrations/embedded", app + ".patch");
    try {
      execFileSync("git", ["apply", "--reverse", "--check", patch], {
        cwd: source,
        stdio: "pipe",
      });
    } catch {
      execFileSync("git", ["apply", "--check", patch], { cwd: source });
      execFileSync("git", ["apply", patch], { cwd: source });
    }
    assertStudioSource(
      source,
      patch,
      app === "calc"
        ? []
        : [path.posix.join(pin.appPath, "src/ifcx-embedded-receiver.ts")],
    );
    if (app !== "calc")
      await writeFile(
        path.join(appRoot, "src/ifcx-embedded-receiver.ts"),
        await readFile(path.join(root, "integrations/embedded-receiver.ts")),
      );
  }
  const output = path.join(root, ".studio-dev/embedded-builds", app);
  await mkdir(output, { recursive: true });
  if (!output.startsWith(path.join(root, ".studio-dev") + path.sep))
    throw Error("Unsafe build output");
  let vite = path.join(appRoot, "node_modules/vite/bin/vite.js");
  try {
    await readFile(vite);
  } catch {
    vite = path.join(source, "node_modules/vite/bin/vite.js");
  }
  const args = [
    vite,
    "build",
    "--outDir",
    output,
    "--emptyOutDir",
    "--base",
    "./",
  ];
  if (app === "calc") args.push("--config", "vite.frame.config.ts");
  if (app === "planner") args.push("--mode", "platform");
  execFileSync(process.execPath, args, {
    cwd: appRoot,
    stdio: "inherit",
    env: {
      ...process.env,
      PATH: path.dirname(process.execPath) + path.delimiter + process.env.PATH,
    },
  });
  if (app === "calc") {
    const ts = createRequire(
      new URL("../viewer/package.json", import.meta.url),
    )("typescript");
    const loader = await readFile(
      path.join(source, "src/lib/isolated.ts"),
      "utf8",
    );
    await writeFile(
      path.join(output, "isolated.js"),
      ts.transpileModule(loader, {
        compilerOptions: {
          target: ts.ScriptTarget.ES2022,
          module: ts.ModuleKind.ESNext,
        },
      }).outputText,
    );
  }
  const htmlPath = path.join(output, "index.html");
  let html = await readFile(htmlPath, "utf8");
  html = html.replace(
    /<script\b[^>]*\bsrc=["']https?:\/\/[^"']+["'][^>]*>\s*<\/script>/gi,
    "",
  );
  await writeFile(htmlPath, html);
  async function entries(dir, prefix = "") {
    let found = [];
    for (const item of await readdir(dir, { withFileTypes: true })) {
      const rel = prefix + item.name;
      if (item.isDirectory())
        found.push(...(await entries(path.join(dir, item.name), rel + "/")));
      else
        found.push({
          path: rel,
          bytes: await readFile(path.join(dir, item.name)),
        });
    }
    return found;
  }
  const files = (await entries(output)).sort((a, b) =>
    a.path.localeCompare(b.path),
  );
  const packed = gzipSync(
    Buffer.from(
      JSON.stringify(
        files.map((f) => ({ path: f.path, data: f.bytes.toString("base64") })),
      ),
    ),
    { level: 9, mtime: 0 },
  );
  const parts = [];
  for (
    let offset = 0, i = 0;
    offset < packed.length;
    offset += 4 * 1024 * 1024, i++
  ) {
    const name = app + ".part" + String(i).padStart(3, "0") + ".gz",
      b = packed.subarray(offset, offset + 4 * 1024 * 1024);
    await writeFile(path.join(vendor, name), b);
    parts.push({ path: name, sha256: hash(b) });
  }
  const licence =
    calcNotice?.bytes ??
    (await readFile(path.join(source, "LICENSE")).catch(() => null));
  const licenseName = app + (licence ? "-LICENSE" : "-NOTICE.txt");
  await writeFile(
    path.join(vendor, licenseName),
    licence ??
      `Upstream package declares MIT. No LICENSE file is present at pinned source ${pin.url}@${pin.commit}. Resolve full licence attribution before public distribution.\n`,
  );
  const patchBytes = await readFile(
    path.join(root, "integrations/embedded", app + ".patch"),
  );
  const locks = [];
  for (const name of new Set([
    "package-lock.json",
    "pnpm-lock.yaml",
    "Cargo.lock",
    ...["package-lock.json", "pnpm-lock.yaml"].map((name) =>
      path.posix.join(pin.appPath, name),
    ),
  ])) {
    const b = await readFile(path.join(source, name)).catch(() => null);
    if (b) locks.push({ path: name, sha256: hash(b) });
  }
  manifest.apps[app] = {
    node: process.version,
    patchSha256: hash(patchBytes),
    receiverSha256:
      app === "calc"
        ? null
        : hash(
            await readFile(
              path.join(root, "integrations/embedded-receiver.ts"),
            ),
          ),
    locks,
    repository: pin.url,
    commit: pin.commit,
    patch: "integrations/embedded/" + app + ".patch",
    packedSha256: hash(packed),
    parts,
    files: files.map((f) => ({
      path: f.path,
      bytes: f.bytes.length,
      sha256: hash(f.bytes),
    })),
    license: licenseName,
    licenseTextAvailable: !!licence,
    ...(calcNotice ? await writeCalcLicense(root, calcNotice) : {}),
  };
  await writeFile(
    path.join(vendor, app + ".json"),
    JSON.stringify(manifest.apps[app], null, 2) + "\n",
  );
  console.log("STUDIO_PACKED", app, files.length, packed.length);
}
