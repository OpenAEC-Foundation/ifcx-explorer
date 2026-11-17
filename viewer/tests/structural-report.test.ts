import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  renderStructuralReport,
  validateStructuralReport,
} from "../src/structural-report.ts";
import { setLanguagePreference } from "../src/i18n/language.ts";
import type { Project } from "../src/project.ts";
const report = JSON.parse(
  readFileSync(
    new URL(
      "../../crates/ifcx-reference/data/structural-b1.json",
      import.meta.url,
    ),
    "utf8",
  ),
);
const fixture = (): Project => {
  const nodes: any = {};
  for (const id of [
    report.element,
    ...report.supports.map((s: any) => s.element),
  ])
    nodes[id] = {
      path: id,
      attributes: {
        "openaec::reference::elementRole": "component",
        "openaec::bounds": [
          [0.47, -41.43, -1.03],
          [0.87, -32.42, -0.43],
        ],
      },
    };
  for (const support of report.supports) {
    nodes[support.element].attributes["openaec::pile"] = { status: "planned" };
    const y = -41.23 + support.xMm / 1000;
    nodes[support.element].attributes["openaec::bounds"] = [
      [0.56, y - 0.11, -20],
      [0.78, y + 0.11, -1],
    ];
  }
  nodes[report.source] = {
    path: report.source,
    attributes: { "openaec::source": {} },
  };
  nodes[report.drawing] = {
    path: report.drawing,
    attributes: { "openaec::drawing": {} },
  };
  nodes[report.member] = {
    path: report.member,
    attributes: { "openaec::analysisMember": { lengthMm: report.lengthMm } },
  };
  nodes["/structural/foundation-b1"] = {
    path: "/structural/foundation-b1",
    attributes: { "openaec::structuralReport": structuredClone(report) },
  };
  const links = [
    { source: report.member, target: report.element, relation: "analyses" },
  ];
  for (const id of [
    report.element,
    ...report.supports.map((s: any) => s.element),
  ]) {
    const source = "/cad-binding" + id;
    nodes[source] = {
      path: source,
      attributes: { "openaec::drawingRef": report.drawing },
    };
    links.push({ source, target: id, relation: "depicts" });
  }
  return {
    nodes,
    links,
    documents: [],
    warnings: [],
    manifest: { projectId: "test" },
  };
};
test("source output is read-only, scoped to selection and linked to physical identities", () => {
  setLanguagePreference("nl", []);
  const p = fixture();
  const html = renderStructuralReport(p, report.element);
  assert.match(html, /8510|8[.\s]510/);
  assert.match(html, /9010|9[.\s]010/);
  assert.match(html, /104,1/);
  assert.match(html, /129,5/);
  assert.match(html, new RegExp(report.supports[0].element));
  assert.match(html, /data-drawing-sheet="\/cad\/d8"/);
  assert.match(html, /58 mm²/);
  assert.match(html, /gekoppelde funderingsmodel/);
  assert.doesNotMatch(html, /<input|<textarea|contenteditable|Voldoet ✓/);
  assert.match(renderStructuralReport(p, "/unrelated"), /Geen gekoppelde/);
  assert.match(
    renderStructuralReport(p, report.supports[1].element),
    /aria-current="true"/,
  );
});
test("English source-output display and escaped program text", () => {
  const p = fixture();
  setLanguagePreference("en", []);
  p.nodes["/structural/foundation-b1"].attributes[
    "openaec::structuralReport"
  ].program = "<img src=x onerror=1>";
  const html = renderStructuralReport(p, report.element);
  assert.match(html, /Source output/);
  assert.match(html, /Foundation/);
  assert.match(html, /&lt;img/);
  assert.doesNotMatch(html, /<img/);
  setLanguagePreference("nl", []);
});
test("malformed consumed values and incorrect model references are rejected", () => {
  for (const mutate of [
    (r: any) => {
      r.lengthMm = 0;
    },
    (r: any) => {
      r.forces[0].myKnM = Infinity;
    },
    (r: any) => {
      r.supports[0].element = "/missing";
    },
    (r: any) => {
      r.bending[0].medKnM = "104";
    },
    (r: any) => {
      r.status = "approved";
    },
    (r: any) => {
      r.coverage.globalPass = true;
    },
    (r: any) => {
      r.drawing = report.element;
    },
    (r: any) => {
      r.supports[0].reactionsKn = [];
    },
    (r: any) => {
      r.forces[0].combination = "99";
    },
    (r: any) => {
      r.supports[0].xMm = 99999;
    },
  ]) {
    const p = fixture();
    const r =
      p.nodes["/structural/foundation-b1"].attributes[
        "openaec::structuralReport"
      ];
    mutate(r);
    assert.throws(() => validateStructuralReport(p, r), /structuralReport/);
  }
});

test("uploaded reports cannot contradict the source profile or use unrelated typed references", () => {
  for (const mutate of [
    (r: any, p: Project) => {
      r.supports[0].element = r.element;
    },
    (r: any, p: Project) => {
      r.supports[0].xMm = 601;
    },
    (r: any, p: Project) => {
      r.loads[0].lengthMm = r.lengthMm + 1;
    },
    (r: any, p: Project) => {
      r.loads[0].valueKnM = 1;
    },
    (r: any, p: Project) => {
      r.displacements[0].combination = "1";
    },
    (r: any, p: Project) => {
      p.links = p.links.filter((l) => l.relation !== "analyses");
    },
    (r: any, p: Project) => {
      p.links = p.links.filter((l) => l.relation !== "depicts");
    },
  ]) {
    const p = fixture();
    const r =
      p.nodes["/structural/foundation-b1"].attributes[
        "openaec::structuralReport"
      ];
    mutate(r, p);
    assert.throws(() => validateStructuralReport(p, r), /structuralReport/);
  }
});
test("schematic uses the actual source load and spring values and preserves a pile on drawing navigation", () => {
  const p = fixture();
  const r =
    p.nodes["/structural/foundation-b1"].attributes[
      "openaec::structuralReport"
    ];
  r.loads[0].valueKnM = -1.234;
  r.supports[0].springKnM = 12345;
  validateStructuralReport(p, r);
  const html = renderStructuralReport(p, report.supports[0].element);
  assert.match(html, /-1,234/);
  assert.match(html, /12[.\s]345/);
  assert.doesNotMatch(html, /data-structural-drawing/);
  assert.match(html, /data-drawing-sheet="\/cad\/d8"/);
});
