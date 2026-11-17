import { test } from "node:test";
import assert from "node:assert/strict";
import * as api from "../src/project";
const fixture = (): api.Project => ({
  manifest: { projectId: "links" },
  documents: [],
  warnings: [],
  nodes: Object.fromEntries(
    [
      {
        path: "/pile",
        attributes: { "openaec::reference::elementRole": "component", "openaec::label": "Paal 1" },
      },
      { path: "/other", attributes: { "openaec::reference::elementRole": "component" } },
      {
        path: "/cad/a",
        attributes: { "openaec::drawing": {}, "openaec::label": "Palenplan" },
      },
      {
        path: "/cad/b",
        attributes: { "openaec::drawing": {}, "openaec::label": "Constructie" },
      },
      ...["a/1", "a/2", "b/1"].map((id) => ({
        path: "/cad/" + id,
        attributes: {
          "ifccad::entity": {},
          "openaec::drawingRef": "/cad/" + id[0],
        },
      })),
      {
        path: "/q",
        attributes: { "openaec::quantity": { value: 3, unit: "m" } },
      },
      ...Array.from({ length: 81 }, (_, i) => ({
        path: "/cost/" + i,
        attributes: {
          "openaec::estimate": { quantity: i === 80 ? "/q" : "/unrelated" },
        },
      })),
    ].map((n) => [n.path, n]),
  ),
  links: [
    ...["a/1", "a/2", "b/1"].map((id) => ({
      source: "/cad/" + id,
      target: "/pile",
      relation: "depicts",
    })),
    { source: "/q", target: "/pile", relation: "quantifies" },
    ...Array.from({ length: 81 }, (_, i) => ({
      source: "/cost/" + i,
      target: i === 80 ? "/pile" : "/other",
      relation: "costs",
    })),
  ],
});
test("drawing links expose each sheet once with all its linked CAD entities", () => {
  const p = fixture();
  assert.deepEqual(api.drawingTargets(p, "/pile"), [
    { sheet: "/cad/a", entities: ["/cad/a/1", "/cad/a/2"] },
    { sheet: "/cad/b", entities: ["/cad/b/1"] },
  ]);
  assert.deepEqual(api.drawingTargets(p, "/other"), []);
});
test("quantity and cost navigation resolves the actual cost row beyond the first page", () => {
  const p = fixture();
  assert.deepEqual(api.costLinkTarget(p, "/pile", "quantifies"), {
    detail: "/q",
    row: "/cost/80",
    quantity: "/q",
  });
  assert.deepEqual(api.costLinkTarget(p, "/pile", "costs"), {
    detail: "/cost/80",
    row: "/cost/80",
    quantity: "/q",
  });
  assert.equal(api.costLinkTarget(p, "/absent", "costs"), undefined);
});
test("an unpriced quantity remains navigable without inventing a cost row", () => {
  const p = fixture();
  delete p.nodes["/cost/80"];
  p.links = p.links.filter((l) => l.source !== "/cost/80");
  assert.deepEqual(api.costLinkTarget(p, "/pile", "quantifies"), {
    detail: "/q",
    quantity: "/q",
  });
});

test("a quantity priced only for another object remains an unpriced target for this selection", () => {
  const p = fixture();
  p.links.find(
    (l) => l.source === "/cost/80" && l.relation === "costs",
  )!.target = "/other";
  assert.deepEqual(api.costLinkTarget(p, "/pile", "quantifies"), {
    detail: "/q",
    quantity: "/q",
  });
});
