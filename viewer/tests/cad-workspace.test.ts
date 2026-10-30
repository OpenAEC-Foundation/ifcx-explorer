import { test } from "node:test";
import assert from "node:assert/strict";
import { CadWorkspaceController } from "../src/cad-sessions";
const ground: any = { sha256: "g", data: "YQ==", mappings: [] },
  piles: any = { sha256: "p", data: "Yg==", mappings: [] };
const wall = { entity: "/cad/d1/e1", handle: "A", layout: "Model" };
test("one workspace switches native documents while preserving per-document selection and paper", async () => {
  const docs = new Map<string, any>();
  let next = 1,
    current: any,
    selections = 0,
    opens = 0;
  const controller = new CadWorkspaceController({
    activateGenerated: async (key) => {
      if (!docs.has(key)) {
        docs.set(key, {
          id: next++,
          layout: "Model",
          edits: "",
          selection: [],
        });
        opens++;
      }
      current = docs.get(key);
      return { documentId: current.id };
    },
    selectGenerated: async (handles, layout) => {
      current.selection = handles;
      if (layout !== undefined) current.layout = layout;
      selections++;
    },
  });
  await controller.show("g", ground, "ground.ifcx", wall);
  docs.get("g").layout = "BG-01";
  docs.get("g").edits = "manual CAD edit";
  await controller.show("p", piles, "pp21.ifcx");
  assert.equal(controller.accepts("g"), false);
  await controller.show("g", ground, "ground.ifcx", wall);
  assert.equal(current.layout, "BG-01");
  assert.equal(current.edits, "manual CAD edit");
  assert.equal(opens, 2);
  assert.equal(selections, 1);
  await controller.show("g", ground, "ground.ifcx");
  assert.equal(current.layout, "BG-01");
  assert.deepEqual(current.selection, []);
  docs.delete("g");
  await controller.show("g", ground, "ground.ifcx", wall);
  assert.equal(opens, 3);
  assert.deepEqual(current.selection, ["A"]);
});
test("late activation cannot select or arm an old document; native tab adoption preserves user intent", async () => {
  let release: any;
  const selected: any[] = [];
  const controller = new CadWorkspaceController({
    activateGenerated: async (key) =>
      key === "g" ? await new Promise((r) => (release = r)) : { documentId: 3 },
    selectGenerated: async (...args) => {
      selected.push(args);
    },
  });
  const old = controller.show("g", ground, "ground.ifcx", wall);
  await new Promise((r) => setTimeout(r, 0));
  const latest = controller.show("p", piles, "pp21.ifcx");
  release({ documentId: 2 });
  await Promise.all([old, latest]);
  assert.deepEqual(selected, []);
  assert.equal(controller.accepts("g"), false);
  assert.equal(controller.accepts("p"), true);
  controller.adopt("g", 2, ["A"], "Model");
  assert.equal(controller.accepts("g"), true);
  controller.invalidate();
  assert.equal(controller.accepts("g"), false);
});

test("a native selection echo cannot reset a later user paper choice", async () => {
  let layout = "Model",
    selects = 0;
  const controller = new CadWorkspaceController({
    activateGenerated: async () => ({ documentId: 2 }),
    selectGenerated: async (_handles, next) => {
      selects++;
      if (next !== undefined) layout = next;
    },
  });
  await controller.show("g", ground, "ground.ifcx");
  controller.adopt("g", 2, ["A"], "Model");
  layout = "BG-01";
  await controller.show("g", ground, "ground.ifcx", wall);
  assert.equal(layout, "BG-01");
  assert.equal(selects, 0);
  assert.equal(controller.accepts("g", 3), false);
});

test("selection uses the mapping of each actual opened document and rejected qualification cannot arm a document", async () => {
  let id = 2;
  const selections: string[][] = [];
  const qualified: number[] = [];
  const c = new CadWorkspaceController({
    activateGenerated: async () => ({ documentId: id }),
    selectGenerated: async (handles) => {
      selections.push(handles);
    },
  });
  const mapping = (ack: any) => {
    qualified.push(ack.documentId);
    return {
      entity: "/cad/d1/e1",
      handle: ack.documentId === 2 ? "B4" : "D6",
      layout: "Model",
    };
  };
  await c.show("g", ground, "ground.ifcx", mapping as any);
  assert.deepEqual(selections, [["B4"]]);
  assert.equal(c.accepts("g", 2), true);
  id = 3;
  await c.show("g", ground, "ground.ifcx", mapping as any);
  assert.deepEqual(selections, [["B4"], ["D6"]]);
  assert.deepEqual(qualified, [2, 3]);
  id = 4;
  await assert.rejects(
    c.show("g", ground, "ground.ifcx", (() => {
      throw Error("invalid source");
    }) as any),
    /invalid source/,
  );
  assert.equal(c.accepts("g", 4), false);
  assert.equal(c.keyForDocument(4), undefined);
});

test("explicit linked navigation selects and focuses the complete native object set", async () => {
  const calls: any[] = [];
  const c = new CadWorkspaceController({
    activateGenerated: async () => ({ documentId: 2 }),
    selectGenerated: async (...args: any[]) => {
      calls.push(args);
    },
  });
  const mappings = [
    wall,
    { entity: "/cad/d1/e2", handle: "B", layout: "Model" },
  ];
  await c.show("g", ground, "ground.ifcx", mappings, true);
  assert.deepEqual(calls, [[["A", "B"], "Model", true]]);
  await c.show("g", ground, "ground.ifcx", mappings);
  assert.equal(
    calls.length,
    1,
    "ordinary re-render must preserve the user's camera",
  );
  await c.show("g", ground, "ground.ifcx", mappings, true);
  assert.equal(
    calls.length,
    2,
    "explicit link must reveal even an unchanged selection",
  );
});

test("background import does not arm selection and foreground wins queued background work", async () => {
  let release: any;
  const calls: string[] = [];
  const c = new CadWorkspaceController({
    activateGenerated: async (key) => {
      calls.push(key);
      if (key === "bg") return await new Promise((r) => (release = r));
      return { documentId: 3 };
    },
    selectGenerated: async () => {},
  });
  let visible = false;
  const preload = c.preload(
    "bg",
    ground,
    "ground.ifcx",
    () => !visible,
    () => {},
  );
  await new Promise((r) => setTimeout(r, 0));
  visible = true;
  const show = c.show("fg", piles, "pp21.ifcx");
  release({ documentId: 2 });
  assert.equal(await preload, true);
  await show;
  assert.equal(c.accepts("bg"), false);
  assert.equal(c.accepts("fg"), true);
  assert.equal(c.keyForDocument(2), "bg");
  assert.equal(
    await c.preload(
      "next",
      ground,
      "next.ifcx",
      () => !visible,
      () => {},
    ),
    false,
  );
  assert.deepEqual(calls, ["bg", "fg"]);
});
