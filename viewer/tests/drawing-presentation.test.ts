import assert from "node:assert/strict";
import { test } from "node:test";
import {
  drawingSheets,
  physicalObjects,
  projectPresentation,
  type Project,
} from "../src/project.ts";

function fixture(): Project {
  return {
    manifest: { projectId: "drawing-presentation-test" },
    documents: [],
    warnings: [],
    links: [],
    nodes: Object.fromEntries(
      ["W1", "W10", "W2"].map((name) => {
        const path = `/cad/${name}`;
        return [path, { path, attributes: { "openaec::label": name, "openaec::drawing": {} } }];
      }),
    ),
  };
}

test("drawing sheets use numeric label order without changing the index order", () => {
  const project = fixture();
  const original = Object.keys(project.nodes);
  assert.deepEqual(drawingSheets(project, "nl-NL").map(({ path }) => path), [
    "/cad/W1", "/cad/W2", "/cad/W10",
  ]);
  assert.deepEqual(Object.keys(project.nodes), original);
});

test("drawing-only packages start on their first drawing without creating model objects", () => {
  const project = fixture();
  assert.deepEqual(projectPresentation(project, "nl-NL"), {
    kind: "drawings", tab: "drawing", shaped: false, initialSelection: "/cad/W1", initialSheet: "/cad/W1",
  });
  assert.deepEqual(physicalObjects(project), []);
});

test("model packages retain physical selection and source-only packages have no presentation", () => {
  const project = fixture();
  project.nodes["/wall"] = { path: "/wall", attributes: { "openaec::reference::elementRole": "component" } };
  assert.deepEqual(projectPresentation(project, "nl-NL"), {
    kind: "building", tab: "drawing", shaped: false, initialSelection: "/wall", initialSheet: "/cad/W1",
  });
  assert.equal(projectPresentation({ ...project, nodes: {} }, "nl-NL"), undefined);
});
