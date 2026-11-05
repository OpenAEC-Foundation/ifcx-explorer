import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, readFile, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { calcLicenseNotice } from "../../integrations/calc-license.mjs";
const hash = (b) => createHash("sha256").update(b).digest("hex");
async function fixture(run) {
  const base = await mkdtemp(path.join(tmpdir(), "ifcx-calc-licence-")),
    source = path.join(base, "source"),
    root = path.join(base, "reference");
  const git = (...args) =>
    execFileSync("git", args, { cwd: source, windowsHide: true });
  try {
    await mkdir(source);
    await mkdir(path.join(source, "packages/embed"), { recursive: true });
    git("init", "-q");
    await writeFile(path.join(source, "README.md"), "# Calc\nMIT licence\n");
    await writeFile(
      path.join(source, "packages/embed/package.json"),
      '{"license":"MIT"}',
    );
    git("add", ".");
    git(
      "-c",
      "user.name=Fixture",
      "-c",
      "user.email=fixture@example.invalid",
      "commit",
      "-qm",
      "Declared MIT",
    );
    const commit = git("rev-parse", "HEAD").toString().trim(),
      dir = path.join(root, "integrations/licenses/calc");
    await mkdir(dir, { recursive: true });
    const text = await readFile(
      new URL("./fixtures/calc-MIT-LICENSE.txt", import.meta.url),
    );
    const origin = {
      version: 1,
      spdx: "MIT",
      source: { commit, upstreamLicenseFileAbsent: true, declarations: [] },
      noticeSha256: hash(text),
      copyright: "Copyright (c) 2026 OpenAEC Foundation and contributors",
      copyrightConfirmedByMaintainer: true,
    };
    for (const name of ["README.md", "packages/embed/package.json"])
      origin.source.declarations.push({
        path: name,
        sha256: hash(git("show", commit + ":" + name)),
      });
    await writeFile(path.join(dir, "LICENSE"), text);
    await writeFile(path.join(dir, "origin.json"), JSON.stringify(origin));
    await run({ root, source, commit, dir, origin });
  } finally {
    assert.ok(base.startsWith(path.resolve(tmpdir()) + path.sep));
    await rm(base, { recursive: true, force: true });
  }
}
test("confirmed MIT notice is tied to actual pinned upstream declarations", () =>
  fixture(async (f) => {
    const result = await calcLicenseNotice(f.root, f.source, f.commit);
    assert.match(
      result.bytes.toString(),
      /Copyright \(c\) 2026 OpenAEC Foundation and contributors/,
    );
    assert.equal(result.origin.source.commit, f.commit);
    assert.equal(result.origin.spdx, "MIT");
  }));
test("a repin, changed notice or changed declaration cannot silently reuse licence evidence", () =>
  fixture(async (f) => {
    await assert.rejects(
      calcLicenseNotice(f.root, f.source, "0".repeat(40)),
      /revision|commit/i,
    );
    f.origin.source.declarations[0].sha256 = "0".repeat(64);
    await writeFile(path.join(f.dir, "origin.json"), JSON.stringify(f.origin));
    await assert.rejects(
      calcLicenseNotice(f.root, f.source, f.commit),
      /declaration/i,
    );
    f.origin.source.declarations[0].sha256 = hash(
      execFileSync("git", ["show", f.commit + ":README.md"], { cwd: f.source }),
    );
    await writeFile(path.join(f.dir, "origin.json"), JSON.stringify(f.origin));
    await writeFile(path.join(f.dir, "LICENSE"), "changed");
    await assert.rejects(
      calcLicenseNotice(f.root, f.source, f.commit),
      /notice checksum/i,
    );
  }));

test("upstream LGPL notices are bound to their source and cannot reuse MIT or mismatched COPYING",()=>fixture(async f=>{
 const paths=["LICENSE","COPYING","NOTICE.md","package.json","packages/embed/package.json"];
 for(const name of paths){
  const bytes=name.endsWith("package.json")?Buffer.from(JSON.stringify({license:"LGPL-3.0-only"})):await readFile(new URL("../../integrations/licenses/calc/"+name,import.meta.url));
  await writeFile(path.join(f.source,name),bytes);
  if(!name.endsWith("package.json"))await writeFile(path.join(f.dir,name),bytes);
 }
 execFileSync("git",["add","."],{cwd:f.source});
 execFileSync("git",["-c","user.name=Fixture","-c","user.email=fixture@example.invalid","commit","-qm","LGPL"],{cwd:f.source});
 const commit=execFileSync("git",["rev-parse","HEAD"],{cwd:f.source}).toString().trim();
 const origin={version:1,spdx:"LGPL-3.0-only",source:{commit,upstreamLicenseFileAbsent:false,declarations:paths.map(name=>({path:name,sha256:hash(execFileSync("git",["show",commit+":"+name],{cwd:f.source}))}))},noticeSha256:hash(await readFile(path.join(f.dir,"LICENSE")))};
 await writeFile(path.join(f.dir,"origin.json"),JSON.stringify(origin));
 const result=await calcLicenseNotice(f.root,f.source,commit);
 assert.equal(result.origin.spdx,"LGPL-3.0-only");assert.ok(result.additional["calc-COPYING"]);
 await writeFile(path.join(f.dir,"COPYING"),"changed");
 await assert.rejects(calcLicenseNotice(f.root,f.source,commit),/notice changed/);
}));
