import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  renderStructuralReport,
  validateStructuralReport,
} from "../src/structural-report.ts";
import type { Project } from "../src/project.ts";
const base = JSON.parse(
  readFileSync(
    new URL(
      "../../crates/ifcx-reference/data/structural-b1.json",
      import.meta.url,
    ),
    "utf8",
  ),
);
function fixture() {
  const p: Project = {
    manifest: { projectId: "test" },
    nodes: {},
    links: [],
    documents: [],
    warnings: [],
  };
  for (const number of [1, 14]) {
    const r = structuredClone(base);
    r.beamNumber = number;
    r.sourceMemberNumber = number === 14 ? 16 : 1;
    r.member = `/analysis/foundation-b${number}`;
    r.element = `/beam${number}`;
    if (number === 14) {
      r.loads[1].lengthMm = 4000;
      r.loads[1].offsetMm = 1000;
      r.outputPages = {
        forces: [23],
        reactions: [20],
        displacements: [29],
        bending: [68],
        torsion: [70],
      };
      r.pages = [...r.pages, 23, 68, 70];
    }
    p.nodes[r.element] = {
      path: r.element,
      attributes: {
        "openaec::reference::elementRole": "component",
        "openaec::bounds": [
          [0.47, -41.43, -1.03],
          [0.87, -32.42, -0.43],
        ],
      },
    };
    p.nodes[r.member] = {
      path: r.member,
      attributes: { "openaec::analysisMember": { lengthMm: r.lengthMm } },
    };
    p.links.push({ source: r.member, target: r.element, relation: "analyses" });
    p.nodes[r.source] = {
      path: r.source,
      attributes: { "openaec::source": {} },
    };
    p.nodes[r.drawing] = {
      path: r.drawing,
      attributes: { "openaec::drawing": {} },
    };
    for (const s of r.supports) {
      const y = -41.23 + s.xMm / 1000;
      p.nodes[s.element] = {
        path: s.element,
        attributes: {
          "openaec::reference::elementRole": "component",
          "openaec::pile": {},
          "openaec::bounds": [
            [0.56, y - 0.11, -20],
            [0.78, y + 0.11, -1],
          ],
        },
      };
    }
    for (const id of [r.element, ...r.supports.map((s: any) => s.element)]) {
      const source = "/binding" + id;
      p.nodes[source] = {
        path: source,
        attributes: { "openaec::drawingRef": r.drawing },
      };
      p.links.push({ source, target: id, relation: "depicts" });
    }
    const path = `/structural/foundation-b${number}`;
    p.nodes[path] = { path, attributes: { "openaec::structuralReport": r } };
  }
  return p;
}
test("shared piles require an explicit calculation choice and keep the chosen report", () => {
  const p = fixture(),
    pile = base.supports[0].element;
  const html = renderStructuralReport(p, pile);
  assert.doesNotMatch(html, /<article/);
  assert.match(html, /data-structural-report="\/structural\/foundation-b14"/);
  const selected = renderStructuralReport(
    p,
    pile,
    "/structural/foundation-b14",
  );
  assert.match(selected, /data-report="\/structural\/foundation-b14"/);
  assert.match(selected, /balk 14/);
  assert.match(selected, /staaf 16/i);
  assert.match(selected, /68/);
  assert.doesNotMatch(
    renderStructuralReport(p, "/beam1", "/structural/foundation-b14"),
    /data-report="\/structural\/foundation-b14"/,
  );
});
test("segmented loads retain their station and range and invalid ranges are rejected", () => {
  const p = fixture(),
    r =
      p.nodes["/structural/foundation-b14"].attributes[
        "openaec::structuralReport"
      ];
  assert.doesNotThrow(() => validateStructuralReport(p, r));
  const html = renderStructuralReport(p, "/beam14");
  assert.match(html, /1[.\s]000/);
  assert.match(html, /5[.\s]000/);
  assert.doesNotMatch(html, /over de volledige rekenlengte/);
  r.loads[1].offsetMm = 6000;
  assert.throws(() => validateStructuralReport(p, r), /structuralReport/);
});
