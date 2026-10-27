import { test } from "node:test";
import assert from "node:assert/strict";
import { matchesHandoff, handshakeConfig } from "../src/studios/protocol.ts";
test("handoff authenticates exact origin, window, token, version and app", () => {
  const child = {},
    expected = {
      origin: "http://127.0.0.1:5174",
      source: child,
      token: "nonce",
      app: "planner",
    };
  const e = {
    origin: expected.origin,
    source: child,
    data: {
      protocol: "openaec-ifcx-handoff",
      version: 1,
      token: "nonce",
      app: "planner",
      type: "ready",
    },
  };
  assert.ok(matchesHandoff(e, expected));
  for (const change of [
    { origin: "https://evil.test" },
    { source: {} },
    { data: { ...e.data, token: "stale" } },
    { data: { ...e.data, version: 2 } },
    { data: { ...e.data, app: "calc" } },
    { data: null },
  ])
    assert.equal(matchesHandoff({ ...e, ...change }, expected), false);
});
test("receiver accepts only explicit loopback viewer origin and UUID token", () => {
  assert.equal(
    handshakeConfig("#ifcx-handoff=x&origin=https%3A%2F%2Fevil.test"),
    null,
  );
  assert.equal(
    handshakeConfig("#ifcx-handoff=x&origin=http%3A%2F%2F127.0.0.1%3A5173"),
    null,
  );
  assert.ok(
    handshakeConfig(
      "#ifcx-handoff=0f2709df-ad67-4b98-8978-062d98f3bc2b&origin=http%3A%2F%2F127.0.0.1%3A5173",
    ),
  );
});
import { openStudio } from "../src/studios/opener.ts";
test("opener reports blocked popup and requires import acknowledgement, rejects stale events", () => {
  const saved = {
    window: globalThis.window,
    location: globalThis.location,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
  };
  const callbacks = new Map<number, () => void>();
  let id = 0,
    listener: any,
    posted: any,
    opened = "",
    reports: string[] = [];
  const child = {
    closed: false,
    postMessage: (m: any) => {
      posted = m;
    },
  };
  Object.assign(globalThis, {
    location: { origin: "http://127.0.0.1:5173" },
    window: {
      open: (url: string) => {
        opened = url;
        return child;
      },
      addEventListener: (_: string, f: any) => {
        listener = f;
      },
      removeEventListener: () => {
        listener = undefined;
      },
    },
    setTimeout: (f: any) => {
      callbacks.set(++id, f);
      return id;
    },
    clearTimeout: (n: number) => callbacks.delete(n),
    setInterval: (f: any) => {
      callbacks.set(++id, f);
      return id;
    },
    clearInterval: (n: number) => callbacks.delete(n),
  });
  try {
    openStudio(
      "planner",
      {
        name: "a.ifc",
        contents: "native",
        warning: "test",
        mediaType: "text/plain",
      },
      (m) => reports.push(m),
    );
    const url = new URL(opened),
      token = new URLSearchParams(url.hash.slice(1)).get("ifcx-handoff");
    const event = (type: string, extra = {}) => ({
      origin: url.origin,
      source: child,
      data: {
        protocol: "openaec-ifcx-handoff",
        version: 1,
        app: "planner",
        token,
        type,
      },
      ...extra,
    });
    listener(event("loaded"));
    assert.ok(!reports.some((s) => s.startsWith("Project geopend")));
    listener(event("ready", { source: {} }));
    assert.equal(posted, undefined);
    listener(event("ready"));
    assert.equal(posted.file.contents, "native");
    assert.ok(!reports.some((s) => s.startsWith("Project geopend")));
    listener(
      event("loaded", {
        data: {
          protocol: "openaec-ifcx-handoff",
          version: 1,
          app: "planner",
          token: "stale",
          type: "loaded",
        },
      }),
    );
    assert.ok(listener);
    listener(event("loaded"));
    assert.ok(reports.at(-1)?.startsWith("Project geopend"));
    assert.equal(callbacks.size, 0);
    reports = [];
    openStudio(
      "planner",
      { name: "a", contents: "", warning: "", mediaType: "" },
      (m) => reports.push(m),
    );
    [...callbacks.values()][0]();
    assert.match(reports.at(-1)!, /Geen laadbevestiging/);
    assert.equal(callbacks.size, 0);
    globalThis.window.open = () => null;
    openStudio(
      "calc",
      { name: "a", contents: "", warning: "", mediaType: "" },
      (m) => reports.push(m),
    );
    assert.match(reports.at(-1)!, /geblokkeerd/);
  } finally {
    Object.assign(globalThis, saved);
  }
});
import receiver from "../../integrations/receiver.ts";
const { receiveProject } = receiver;
test("receiver revokes a pending native import on authenticated cancel and deadline", async () => {
  const saved = {
    window: globalThis.window,
    location: globalThis.location,
    document: globalThis.document,
    history: globalThis.history,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
  };
  try {
    for (const expired of [false, true]) {
      let listener: any,
        banner: any,
        control: any,
        release: any,
        committed = false;
      const sent: any[] = [],
        timers = new Map<number, () => void>();
      let serial = 0;
      const opener = { postMessage: (m: any) => sent.push(m) },
        token = "0f2709df-ad67-4b98-8978-062d98f3bc2b";
      Object.assign(globalThis, {
        location: {
          hash:
            "#ifcx-handoff=" + token + "&origin=http%3A%2F%2F127.0.0.1%3A5173",
          pathname: "/",
          search: "",
        },
        history: { replaceState: () => {} },
        document: {
          createElement: () => ({
            setAttribute: () => {},
            style: {},
            dataset: {},
          }),
          body: {
            append: (b: any) => {
              banner = b;
            },
          },
        },
        window: {
          opener,
          addEventListener: (_: string, f: any) => {
            listener = f;
          },
          removeEventListener: () => {
            listener = undefined;
          },
        },
        setTimeout: (f: any) => {
          timers.set(++serial, f);
          return serial;
        },
        clearTimeout: (id: number) => timers.delete(id),
        setInterval: () => ++serial,
        clearInterval: () => {},
      });
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      receiveProject("pile", async (_file: any, guard: any) => {
        control = guard;
        await gate;
        guard.assertActive();
        committed = true;
        return "36";
      });
      const event = (type: string, origin = "http://127.0.0.1:5173") => ({
        origin,
        source: opener,
        data: {
          protocol: "openaec-ifcx-handoff",
          version: 1,
          token,
          app: "pile",
          type,
          file: { name: "test.ifcpp", contents: "{}", warning: "test" },
        },
      });
      const pending = listener(event("project"));
      assert.ok(control, "native loader must receive revocation guard");
      assert.equal(
        timers.size,
        1,
        "deadline survives while native parsing is pending",
      );
      listener(event("cancel", "https://evil.test"));
      assert.equal(control.signal.aborted, false);
      if (expired) [...timers.values()][0]();
      else listener(event("cancel"));
      assert.equal(control.signal.aborted, true);
      release();
      await pending;
      assert.equal(committed, false);
      assert.equal(banner.dataset.loaded, undefined);
      assert.ok(!sent.some((m) => m.type === "loaded"));
      assert.equal(timers.size, 0);
    }
  } finally {
    Object.assign(globalThis, saved);
  }
});
