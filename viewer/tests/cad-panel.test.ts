import { test } from "node:test";
import assert from "node:assert/strict";
import { CadPanel } from "../src/cad-panel";

test("a rejected switch recovers from a confirmed native tab or selection, while pending switches stay fenced", async () => {
  const prior = {
    window: (globalThis as any).window,
    location: (globalThis as any).location,
    document: (globalThis as any).document,
  };
  const listeners = new Map<string, Function>();
  const origin = "https://viewer.example";
  let token = "",
    command = false,
    badSource = false,
    nextId = 1,
    holdKey = "",
    release: Function | undefined;
  const ids = new Map<string, number>(),
    activated: string[] = [],
    selected: string[] = [],
    directions: (boolean | undefined)[] = [];
  const keyA = "/cad/d1:" + "a".repeat(64),
    keyB = "/cad/d7:" + "b".repeat(64);
  const frame: any = {
    dataset: {},
    addEventListener: (n: string, f: Function) =>
      listeners.set("frame-" + n, f),
    removeEventListener: (n: string) => listeners.delete("frame-" + n),
    remove: () => {},
    contentWindow: {},
  };
  const reply = (data: any) =>
    queueMicrotask(() =>
      listeners.get("message")?.({
        origin,
        source: frame.contentWindow,
        data: { channel: "ocdraw-ocs", token, ...data },
      }),
    );
  frame.contentWindow.postMessage = (message: any) => {
    if (message.op === "init") {
      token = message.token;
      reply({ status: "ready" });
      return;
    }
    if (message.op === "activate") {
      const respond = () => {
        if (command) {
          reply({ id: message.id, status: "error", message: "Finish command" });
          return;
        }
        if (!ids.has(message.key) && !message.base64) {
          reply({
            id: message.id,
            role: "generated",
            status: "source-required",
          });
          return;
        }
        if (!ids.has(message.key)) ids.set(message.key, nextId++);
        reply({
          id: message.id,
          role: "generated",
          status: "opened",
          documentId: ids.get(message.key),
          ifcxImport: {
            backend: "opencaddocument",
            sourceSha256: (badSource
              ? "c"
              : message.key === keyA
                ? "a"
                : "b"
            ).repeat(64),
            validation: { strictAvailable: true, status: "valid" },
            viewerSelection: {
              format: "ifccad",
              qualification: "actualStudioIfcxImport",
              entities: [
                {
                  path: (message.key === keyA ? "/cad/d1" : "/cad/d7") + "/e1",
                  handle: "A",
                  layout: "Model",
                },
              ],
            },
            diagnostics: [],
          },
        });
      };
      if (message.key === holdKey) {
        release = respond;
        holdKey = "";
      } else respond();
      return;
    }
    if (message.op === "select")
      reply({
        id: message.id,
        role: "generated",
        status: "selected",
        documentId: message.documentId,
      });
  };
  const status: any = {},
    button: any = { setAttribute: () => {} },
    stage = {
      append: () => queueMicrotask(() => listeners.get("frame-load")?.()),
    };
  const host: any = {
    innerHTML: "",
    hidden: false,
    dataset: {},
    classList: { remove: () => {}, toggle: () => false },
    querySelector: (q: string) =>
      q === ".cad-status" ? status : q === ".cad-stage" ? stage : button,
  };
  const project: any = {
    nodes: {
      "/cad/d1": { attributes: { "openaec::label": "Ground" } },
      "/cad/d7": { attributes: { "openaec::label": "Piles" } },
      "/cad/d1/e1": {
        attributes: { "ifccad::entity": {}, "openaec::drawingRef": "/cad/d1" },
      },
      "/cad/d7/e1": {
        attributes: { "ifccad::entity": {}, "openaec::drawingRef": "/cad/d7" },
      },
    },
    links: [],
    warnings: [],
    cadSources: {
      "/cad/d1": { rich: true, sha256: "a".repeat(64) },
      "/cad/d7": { rich: true, sha256: "b".repeat(64) },
    },
  };
  const drawing = (root: string) => ({
    format: "IFCX",
    name: root === "/cad/d1" ? "ground.ifcx" : "pp21.ifcx",
    sha256: (root === "/cad/d1" ? "a" : "b").repeat(64),
    rich: true,
    data: "YQ==",
  });
  (globalThis as any).window = {
    addEventListener: (n: string, f: Function) => listeners.set(n, f),
    removeEventListener: (n: string) => listeners.delete(n),
  };
  (globalThis as any).location = { origin };
  (globalThis as any).document = {
    createElement: () => frame,
    getElementById: () => null,
  };
  const panel = new CadPanel(
    host,
    (id, fromCad) => {
      selected.push(id);
      directions.push(fromCad);
    },
    (sheet) => activated.push(sheet),
  );
  (panel as any).prepared.set(
    project,
    new Map([
      [keyA, Promise.resolve(drawing("/cad/d1"))],
      [keyB, Promise.resolve(drawing("/cad/d7"))],
    ]),
  );
  const tick = () => new Promise((r) => setTimeout(r, 0));
  try {
    await panel.show(project, "/cad/d1", "", "");
    assert.match(
      status.textContent,
      /^IFCX geopend/,
      "A source without preflight mappings must use the actual import acknowledgement",
    );
    await panel.show(project, "/cad/d7", "", "");
    await panel.show(project, "/cad/d1", "", "");
    command = true;
    await panel.show(project, "/cad/d7", "", "");
    assert.match(status.textContent, /IFCX-paneel/);
    command = false;
    reply({
      status: "document-activated",
      role: "generated",
      key: keyB,
      documentId: ids.get(keyB),
      handles: [],
      layout: "Model",
    });
    await tick();
    assert.equal(activated.at(-1), "/cad/d7");
    assert.match(status.textContent, /IFCX geopend/);
    reply({
      status: "selection-changed",
      role: "generated",
      documentId: ids.get(keyB),
      handles: ["A"],
      layout: "Model",
    });
    await tick();
    assert.equal(selected.at(-1), "/cad/d7/e1");
    assert.equal(directions.at(-1), true);
    holdKey = keyA;
    const pending = panel.show(project, "/cad/d1", "", "");
    await tick();
    const count = activated.length;
    reply({
      status: "document-activated",
      role: "generated",
      key: keyB,
      documentId: ids.get(keyB),
      handles: [],
      layout: "Model",
    });
    await tick();
    assert.equal(activated.length, count);
    release!();
    await pending;
    command = true;
    await panel.show(project, "/cad/d7", "", "");
    command = false;
    // No tab switch: a user selection on the still-active ground drawing recovers too.
    reply({
      status: "selection-changed",
      role: "generated",
      documentId: ids.get(keyA),
      handles: ["A"],
      layout: "Model",
    });
    await tick();
    assert.equal(selected.at(-1), "/cad/d1/e1");
    assert.equal(activated.at(-1), "/cad/d1");
    // A reopened native document with an invalid source report must never
    // recover through the old document's cached identity map.
    ids.delete(keyA);
    badSource = true;
    await panel.show(project, "/cad/d1", "", "");
    assert.match(status.textContent, /IFCX-paneel/);
    const activationCount = activated.length,
      selectionCount = selected.length;
    reply({
      status: "document-activated",
      role: "generated",
      key: keyA,
      documentId: ids.get(keyA),
      handles: ["A"],
      layout: "Model",
    });
    await tick();
    assert.equal(activated.length, activationCount);
    assert.equal(selected.length, selectionCount);
  } finally {
    panel.reset();
    for (const [key, value] of Object.entries(prior)) {
      if (value === undefined) delete (globalThis as any)[key];
      else (globalThis as any)[key] = value;
    }
  }
});
