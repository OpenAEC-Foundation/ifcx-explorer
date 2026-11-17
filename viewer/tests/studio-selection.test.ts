import { test } from "node:test";
import assert from "node:assert/strict";
import { studioSelection } from "../src/studios/selection.ts";
const nodes: any = {
  "/e": { path: "/e", attributes: { "openaec::reference::elementRole": "component" } },
  "/q": { path: "/q", attributes: { "openaec::quantity": {} } },
  "/c": { path: "/c", attributes: { "openaec::estimate": { quantity: "/q" } } },
  "/task": { path: "/task", attributes: { "openaec::activity": {} } },
  "/ground/pile-plan-integration": {
    path: "/ground/pile-plan-integration",
    attributes: {
      "openaec::pilePlanInput": { loads: [{ element: "/e", number: 41 }] },
    },
  },
};
const p: any = {
  nodes,
  links: [
    { source: "/q", target: "/e", relation: "quantifies" },
    { source: "/c", target: "/e", relation: "costs" },
    { source: "/task", target: "/e", relation: "schedules" },
  ],
  documents: [],
  manifest: { projectId: "test" },
  warnings: [],
};
test("quantity and cost reveal the same native row with distinct active columns", () => {
  assert.deepEqual(studioSelection(p, "/e", "quantifies"), {
    app: "calc",
    selection: { ids: ["/c"], column: "quantity" },
  });
  assert.deepEqual(studioSelection(p, "/e", "costs"), {
    app: "calc",
    selection: { ids: ["/c"], column: "description" },
  });
});
test("task links retain destinations; pile links use source load numbers; missing links stay absent", () => {
  assert.deepEqual(studioSelection(p, "/e", "schedules"), {
    app: "planner",
    selection: { ids: ["/task"] },
  });
  assert.deepEqual(studioSelection(p, "/e", "pile"), {
    app: "pile",
    selection: { ids: ["41"] },
  });
  assert.equal(studioSelection(p, "/missing", "costs"), undefined);
  assert.equal(studioSelection(p, "/missing", "pile"), undefined);
});
