import { readFile, writeFile, mkdir } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import path from "node:path";
const hash = (b) => createHash("sha256").update(b).digest("hex");
export async function calcLicenseNotice(root, source, commit) {
  const dir = path.join(root, "integrations/licenses/calc"),
    originBytes = await readFile(path.join(dir, "origin.json")),
    origin = JSON.parse(originBytes.toString("utf8")),
    bytes = await readFile(path.join(dir, "LICENSE"));
  if (origin.spdx === "LGPL-3.0-only") {
    if (origin.source?.commit !== commit || !/^[a-f0-9]{40}$/.test(commit) || origin.source.upstreamLicenseFileAbsent !== false) throw Error("Calc licence source revision mismatch");
    const head = execFileSync("git",["rev-parse","HEAD"],{cwd:source,encoding:"utf8",windowsHide:true}).trim();
    if (head !== commit || hash(bytes) !== origin.noticeSha256 || !bytes.toString().includes("GNU LESSER GENERAL PUBLIC LICENSE")) throw Error("Calc upstream licence mismatch");
    for (const name of ["LICENSE","COPYING","NOTICE.md","package.json","packages/embed/package.json"]) {
      const declaration = origin.source.declarations.find(d=>d.path===name);
      const content=execFileSync("git",["show",`${commit}:${name}`],{cwd:source,windowsHide:true});
      if (!declaration || hash(content)!==declaration.sha256) throw Error("Calc licence declaration mismatch: "+name);
      if (name.endsWith("package.json") && JSON.parse(content).license!==origin.spdx) throw Error("Calc package licence mismatch");
      if (["LICENSE","COPYING","NOTICE.md"].includes(name) && hash(await readFile(path.join(dir,name)))!==hash(content)) throw Error("Calc upstream notice changed: "+name);
    }
    return {bytes,origin,originBytes,additional:{"calc-COPYING":await readFile(path.join(dir,"COPYING")),"calc-UPSTREAM-NOTICE.md":await readFile(path.join(dir,"NOTICE.md"))}};
  }
  if (origin.source?.commit !== commit || !/^[a-f0-9]{40}$/.test(commit))
    throw Error("Calc licence source revision mismatch");
  if (
    origin.spdx !== "MIT" ||
    origin.copyrightConfirmedByMaintainer !== true ||
    typeof origin.copyright !== "string" ||
    !origin.copyright.trim()
  )
    throw Error("Calc copyright confirmation missing");
  if (
    hash(bytes) !== origin.noticeSha256 ||
    !bytes.toString("utf8").includes(origin.copyright)
  )
    throw Error("Calc licence notice checksum mismatch");
  const head = execFileSync("git", ["rev-parse", "HEAD"], {
    cwd: source,
    encoding: "utf8",
    windowsHide: true,
  }).trim();
  if (head !== commit) throw Error("Calc licence source commit mismatch");
  const declarations = origin.source.declarations;
  if (
    !Array.isArray(declarations) ||
    declarations.length !== 2 ||
    !["README.md", "packages/embed/package.json"].every((p) =>
      declarations.some((d) => d.path === p),
    )
  )
    throw Error("Calc MIT declarations missing");
  for (const d of declarations) {
    const content = execFileSync("git", ["show", `${commit}:${d.path}`], {
      cwd: source,
      windowsHide: true,
    });
    if (hash(content) !== d.sha256)
      throw Error("Calc licence declaration checksum mismatch: " + d.path);
    if (
      d.path.endsWith("package.json") &&
      JSON.parse(content.toString("utf8")).license !== "MIT"
    )
      throw Error("Calc package no longer declares MIT");
  }
  return { bytes, origin, originBytes };
}
export async function writeCalcLicense(root, notice) {
  const vendor = path.join(root, "viewer/vendor/studios");
  await mkdir(vendor, { recursive: true });
  await writeFile(path.join(vendor, "calc-LICENSE"), notice.bytes);
  await writeFile(
    path.join(vendor, "calc-license-origin.json"),
    notice.originBytes,
  );
  const additionalLicenses=[];
  for (const [name,content] of Object.entries(notice.additional ?? {})) {
    await writeFile(path.join(vendor,name),content);
    additionalLicenses.push({path:name,sha256:hash(content)});
  }
  if (notice.origin.spdx === "LGPL-3.0-only") {
    await writeFile(path.join(vendor,"calc-NOTICE.txt"),`Open Calc Studio ${notice.origin.source.commit}: LGPL-3.0-only. Exact upstream LICENSE, COPYING and NOTICE.md are supplied. Local modifications add native linked-item selection and finite-height layout compatibility to the embedded frame. Patched corresponding source and build inputs are supplied in legal/ifcx-source.tar.gz. See calc-UPSTREAM-NOTICE.md for Blueprint and font attribution.\n`);
    return {license:"calc-LICENSE",licenseTextAvailable:true,licenseSha256:hash(notice.bytes),licenseProvenance:"calc-license-origin.json",licenseProvenanceSha256:hash(notice.originBytes),additionalLicenses};
  }
  await writeFile(
    path.join(vendor, "calc-NOTICE.txt"),
    `Open Calc Studio declares MIT in README.md and packages/embed/package.json at ${notice.origin.source.commit}. The upstream revision has no LICENSE file. The complete MIT distribution notice is supplied as calc-LICENSE with the copyright holder confirmed by the project user: ${notice.origin.copyright}. Provenance, immutable source declarations and notice checksums are recorded in calc-license-origin.json. This supplements the existing MIT declaration; third-party component licences remain unchanged.\n`,
  );
  return {
    license: "calc-LICENSE",
    licenseTextAvailable: true,
    licenseSha256: hash(notice.bytes),
    licenseProvenance: "calc-license-origin.json",
    licenseProvenanceSha256: hash(notice.originBytes),
  };
}
