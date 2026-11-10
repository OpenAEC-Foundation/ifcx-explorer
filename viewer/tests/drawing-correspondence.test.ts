import assert from "node:assert/strict";
import { test } from "node:test";
import { mappedSelections } from "../src/cad-state.ts";
import {
  drawingCorrespondence,
  drawingTargets,
  selectionFor,
  validateProjection,
  type Project,
} from "../src/project.ts";

const sheet = "/cad/d1";
const outline = `${sheet}/e1`;
const verified = `${sheet}/e2`;
const first = "/model/a";
const second = "/model/b";
const unrelated = "/model/c";

function fixture(
  kind: "alternatives" | "model-parts" = "alternatives",
): Project {
  const layout = `${sheet}/layout/1`;
  const members = [first, second, unrelated].map((path) => ({
    path,
    attributes: {
      "openaec::member": {
        lengthMm: 100,
        massKgPerM: 1,
        profile: "test",
        status: "source",
      },
    },
  }));
  const cad = {
    "openaec::drawingRef": sheet,
    "ifccad::entity": {},
    "ifccad::geom::lineSegment": { start: [0, 0, 0], end: [10, 0, 0] },
  };
  const nodes = [
    ...members,
    {
      path: sheet,
      attributes: {
        "openaec::drawing": {
          axis: 2,
          valueM: 0,
          name: "Test sheet",
          kind: "test",
          layout,
          unit: "mm",
        },
      },
    },
    { path: layout, attributes: { "ifccad::layout": { name: "Model" } } },
    { path: verified, attributes: cad },
    {
      path: outline,
      attributes: {
        ...cad,
        "openaec::annotation": {
          kind: "registration",
          drawingCorrespondence: {
            kind,
            sourceHandle: 25,
            reason: "Two measured candidates",
            candidates: [
              { target: first, note: "12 mm" },
              { target: second, note: "19 mm" },
            ],
          },
        },
      },
    },
  ];
  return {
    manifest: { projectId: "drawing-correspondence-test" },
    documents: [],
    warnings: [],
    nodes: Object.fromEntries(nodes.map((node) => [node.path, node])),
    links: [
      { source: verified, target: first, relation: "depicts" },
      { source: outline, target: first, relation: "drawingCandidate" },
      { source: outline, target: second, relation: "drawingCandidate" },
    ],
  };
}

test("a shared outline keeps both model candidates and does not select one implicitly", () => {
  for (const kind of ["alternatives", "model-parts"] as const) {
    const project = fixture(kind);
    validateProjection(project);
    assert.equal(drawingCorrespondence(project, outline)?.kind, kind);
    assert.deepEqual(drawingTargets(project, first), [
      { sheet, entities: [verified, outline] },
    ]);
    assert.deepEqual(drawingTargets(project, second), [
      { sheet, entities: [outline] },
    ]);
    assert.equal(selectionFor(project, outline, unrelated), unrelated);
    assert.equal(selectionFor(project, verified, unrelated), first);
    const mapping = { entity: outline, handle: "19", layout: "Model" };
    assert.deepEqual(
      mappedSelections(
        { data: "", sha256: "", mappings: [mapping] },
        project,
        second,
        second,
      ),
      [mapping],
    );
  }
});

test("a measured warning can qualify a direct link while retaining its selection", () => {
  const project = fixture();
  const annotation = project.nodes[outline].attributes["openaec::annotation"];
  annotation.drawingCorrespondence.kind = "difference";
  annotation.drawingCorrespondence.candidates.length = 1;
  project.links = [{ source: outline, target: first, relation: "depicts" }];
  validateProjection(project);
  assert.equal(
    drawingCorrespondence(project, outline)?.candidates[0].note,
    "12 mm",
  );
  assert.equal(selectionFor(project, outline, unrelated), first);
});

test("missing, unlinked and duplicate drawing evidence is rejected", () => {
  for (const corrupt of [
    (p: Project) => {
      delete p.nodes[outline].attributes["openaec::annotation"];
    },
    (p: Project) => {
      p.links.pop();
    },
    (p: Project) => {
      const candidates =
        p.nodes[outline].attributes["openaec::annotation"].drawingCorrespondence
          .candidates;
      candidates[1].target = candidates[0].target;
    },
  ]) {
    const project = fixture();
    corrupt(project);
    assert.throws(
      () => validateProjection(project),
      /drawingCorrespondence|drawingCandidate/,
    );
  }
});
