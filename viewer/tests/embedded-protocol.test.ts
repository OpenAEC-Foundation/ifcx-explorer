import { test } from "node:test";
import assert from "node:assert/strict";
import api from "../../integrations/embedded-receiver";
const token = "2d997d9c-f6b8-4c44-b420-68330409bd61";
function fixture(load?: any, select?: any) {
  const parent = {},
    sent: any[] = [];
  let receive: any,
    loads = 0;
  const host: any = {
    location: {
      origin: "https://example.test",
      hash: "#ifcx-embed=" + token + "&origin=https%3A%2F%2Fexample.test",
    },
    parent,
    addEventListener: (_n: string, f: any) => (receive = f),
    removeEventListener: () => {},
  };
  (parent as any).postMessage = (m: any) => sent.push(m);
  const bridge = api.connectEmbedded(host, "planner", {
    load: async (f: any, g: any) => {
      loads++;
      if (load) await load(f, g);
      return "22 activities";
    },
    exportFile: async () => "native edited IFC",
    select,
  });
  const message = (type: string, extra: any = {}, event: any = {}) =>
    receive({
      origin: host.location.origin,
      source: parent,
      data: {
        protocol: "openaec-ifcx-embedded",
        version: 1,
        token,
        app: "planner",
        type,
        id: type,
        file: { name: "school.ifc", contents: "IFC", warning: "example" },
        ...extra,
      },
      ...event,
    });
  return { bridge, message, sent, loads: () => loads };
}
test("embedded native import requires exact parent/origin/token and happens once", async () => {
  const f = fixture();
  await f.message("init", {}, { origin: "https://other.test" });
  await f.message("init", { token: "other" });
  await f.message("init", {}, { source: {} });
  assert.equal(f.loads(), 0);
  await f.message("init");
  await f.message("init");
  assert.equal(f.loads(), 1);
  assert.equal(f.sent[0].type, "loaded");
  assert.equal(f.sent[0].summary, "22 activities");
  await f.message("export");
  assert.equal(f.sent.at(-1).contents, "native edited IFC");
  f.bridge.close();
});
test("disposing a pending native import fences its late acknowledgement", async () => {
  let release: any;
  const f = fixture(async () => new Promise((r) => (release = r)));
  const pending = f.message("init");
  await Promise.resolve();
  await f.message("dispose");
  release();
  await pending;
  assert.equal(
    f.sent.some((m) => m.type === "loaded"),
    false,
  );
});
test("malformed payload and export before import fail without loading a sample", async () => {
  const f = fixture();
  await f.message("export");
  assert.equal(f.sent.at(-1).type, "error");
  await f.message("init", { file: { contents: 23 } });
  assert.equal(f.loads(), 0);
  assert.equal(f.sent.at(-1).type, "error");
  f.bridge.close();
});

test("selection is authenticated, bounded and acknowledged only after native load", async () => {
  const calls: any[] = [];
  const f = fixture(undefined, async (s: any) => {
    calls.push(s);
    return "selected task";
  });
  await f.message("select", { selection: { ids: ["/task"] } });
  assert.equal(f.sent.at(-1).type, "error");
  await f.message("init");
  for (const ids of [[], [23], Array(129).fill("/task")]) {
    await f.message("select", { selection: { ids } });
    assert.equal(f.sent.at(-1).type, "error");
  }
  await f.message(
    "select",
    { selection: { ids: ["/task"] } },
    { origin: "https://other.test" },
  );
  assert.equal(calls.length, 0);
  await f.message("select", { selection: { ids: ["/task"] } });
  assert.equal(calls.length, 1);
  assert.equal(f.sent.at(-1).type, "selected");
  assert.equal(f.sent.at(-1).summary, "selected task");
  f.bridge.close();
});

test("disposed selection cannot acknowledge into a replaced project", async () => {
  let release: any;
  const f = fixture(
    undefined,
    async () =>
      new Promise<string>((resolve) => {
        release = resolve;
      }),
  );
  await f.message("init");
  const pending = f.message("select", { selection: { ids: ["/task"] } });
  await Promise.resolve();
  await f.message("dispose");
  release("late selection");
  await pending;
  assert.equal(f.sent.filter((m) => m.type === "selected").length, 0);
});
