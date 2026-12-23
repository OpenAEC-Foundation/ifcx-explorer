import { test } from "node:test";
import assert from "node:assert/strict";
import { ProjectLoader, projectCadSource } from "../src/project-loader.ts";
class Transport {
  onmessage: ((e: any) => void) | null = null;
  onerror: ((e: any) => void) | null = null;
  sent: any[] = [];
  terminated = false;
  postMessage(message: any, transfer?: any[]) {
    this.sent.push({ message, transfer });
  }
  terminate() {
    this.terminated = true;
  }
  answer(data: any) {
    this.onmessage?.({ data });
  }
}
const descriptor = { name: "drawing.ifcx", sha256: "a".repeat(64), rich: true };
const projection: any = {
  nodes: {},
  links: [],
  warnings: [],
  cadSources: { "/cad/d1": descriptor },
};
const source = { ...descriptor, data: "e30=" };
test("project worker stays alive and drawing bytes are fetched once on demand", async () => {
  const t = new Transport(),
    l = new ProjectLoader(() => t),
    bytes = new ArrayBuffer(4),
    opening = l.load(bytes);
  assert.equal(t.sent[0].message.op, "load");
  assert.deepEqual(t.sent[0].transfer, [bytes]);
  t.answer({ id: 1, json: JSON.stringify(projection) });
  const p = await opening;
  assert.equal(t.terminated, false);
  assert.equal((p.cadSources!["/cad/d1"] as any).data, undefined);
  const first = projectCadSource(p, "/cad/d1"),
    same = projectCadSource(p, "/cad/d1");
  assert.equal(t.sent.length, 2);
  assert.equal(t.sent[1].message.op, "source");
  t.answer({ id: 2, json: JSON.stringify(source) });
  assert.deepEqual(await first, source);
  assert.deepEqual(await same, source);
  assert.deepEqual(await projectCadSource(p, "/cad/d1"), source);
  assert.equal(t.sent.length, 2);
  await assert.rejects(projectCadSource(p, "/missing"));
  l.close();
  assert.equal(t.terminated, true);
  await assert.rejects(projectCadSource(p, "/cad/d1"));
});
test("a node that only groups others gets empty attributes", async () => {
  const t = new Transport(),
    opening = new ProjectLoader(() => t).load(new ArrayBuffer(4));
  t.answer({ id: 1, json: JSON.stringify({ ...projection, nodes: { "/group": { path: "/group", children: { a: "/a" } } } }) });
  assert.deepEqual((await opening).nodes["/group"].attributes, {});
});
test("failed replacement cannot close the accepted project, and closed replies cannot supply another project", async () => {
  const t = new Transport(),
    old = new ProjectLoader(() => t),
    ready = old.load(new ArrayBuffer(1));
  t.answer({ id: 1, json: JSON.stringify(projection) });
  const p = await ready;
  const nt = new Transport(),
    next = new ProjectLoader(() => nt),
    bad = next.load(new ArrayBuffer(2));
  nt.answer({ id: 1, error: "invalid ZIP" });
  await assert.rejects(bad, /invalid ZIP/);
  next.close();
  assert.equal(t.terminated, false);
  const pending = projectCadSource(p, "/cad/d1");
  old.close();
  await assert.rejects(pending, /gesloten|closed/);
  t.answer({ id: 2, json: JSON.stringify(source) });
  await assert.rejects(projectCadSource(p, "/cad/d1"));
});
test("mismatched lazy sources are rejected, not cached, and can be retried", async () => {
  const t = new Transport(),
    l = new ProjectLoader(() => t),
    opening = l.load(new ArrayBuffer(1));
  t.answer({ id: 1, json: JSON.stringify(projection) });
  const p = await opening;
  const bad = projectCadSource(p, "/cad/d1");
  t.answer({
    id: 2,
    json: JSON.stringify({ ...source, sha256: "b".repeat(64) }),
  });
  await assert.rejects(bad, /bron|source|metadata/);
  const retry = projectCadSource(p, "/cad/d1");
  t.answer({ id: 3, json: JSON.stringify(source) });
  assert.deepEqual(await retry, source);
  l.close();
});

test("a resolved source response cannot publish after the project is closed in the same turn", async () => {
  const t = new Transport(),
    l = new ProjectLoader(() => t),
    opening = l.load(new ArrayBuffer(1));
  t.answer({ id: 1, json: JSON.stringify(projection) });
  const p = await opening;
  const pending = projectCadSource(p, "/cad/d1");
  t.answer({ id: 2, json: JSON.stringify(source) });
  l.close();
  await assert.rejects(pending, /gesloten|closed/);
});

test("prepared worker session has the same lazy source ownership without transferring a ZIP", async () => {
  const t = new Transport(),
    l = new ProjectLoader(() => t),
    opening = l.loadPrepared();
  assert.equal(t.sent[0].message.op, "prepared");
  assert.deepEqual(t.sent[0].transfer, []);
  t.answer({ id: 1, json: JSON.stringify(projection) });
  const p = await opening;
  const pending = projectCadSource(p, "/cad/d1");
  t.answer({ id: 2, json: JSON.stringify(source) });
  assert.deepEqual(await pending, source);
  l.close();
  await assert.rejects(projectCadSource(p, "/cad/d1"));
});
