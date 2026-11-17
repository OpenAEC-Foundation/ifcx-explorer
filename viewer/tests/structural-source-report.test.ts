import { selectionFor } from "../src/project.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  renderStructuralSourceReports,
  validateStructuralSourceReport,
} from "../src/structural-source-report.ts";
import { setLanguagePreference } from "../src/i18n/language.ts";
const read = (name: string) =>
  JSON.parse(
    readFileSync(
      new URL("../../crates/ifcx-reference/data/" + name, import.meta.url),
      "utf8",
    ),
  );
const foundation = read("foundation-source-output.json"),
  lintels = read("lintel-source-output.json");
function fixture() {
  const nodes: any = {
    "/sources/structure": {
      path: "/sources/structure",
      attributes: { "openaec::source": {} },
    },
    "/cad/d8": { path: "/cad/d8", attributes: { "openaec::drawing": {} } },
  };
  for (const group of foundation.groups) {
    const path = "/structural/foundation-b" + group.beamNumber;
    nodes[path] = {
      path,
      attributes: {
        "openaec::structuralSourceReport": {
          version: 1,
          kind: "foundation-group",
          source: "/sources/structure",
          drawing: "/cad/d8",
          modelRefs: [],
          payload: {
            group,
            program: foundation.program,
            date: foundation.date,
            material: foundation.material,
            reinforcement: foundation.reinforcement,
            combinations: foundation.combinations,
            binding: {
              status: "not-established",
              elementRefs: [],
              basis: [],
              limits: [],
            },
          },
        },
      },
    };
  }
  for (const c of lintels.cases) {
    nodes[c.id] = {
      path: c.id,
      attributes: {
        "openaec::structuralSourceReport": {
          version: 1,
          kind: "lintel-choice",
          source: "/sources/structure",
          drawing: "/cad/d8",
          modelRefs: [],
          payload: {
            ...c,
            modelRefs: [],
            drawingRefs: [],
            binding: { ...c.binding, status: "source-only" },
          },
        },
      },
    };
  }
  return { nodes, links: [], warnings: [], documents: [], manifest: {} } as any;
}
test("all nineteen groups and five choices validate, render and keep source-only reports selectable", () => {
  setLanguagePreference("nl", []);
  const p = fixture();
  for (const node of Object.values(p.nodes) as any[]) {
    const r = node.attributes["openaec::structuralSourceReport"];
    if (r) validateStructuralSourceReport(p, node.path, r);
  }
  const html = renderStructuralSourceReports(
    p,
    "/unlinked",
    "/structural/foundation-b4",
  );
  assert.equal((html.match(/data-structural-report=/g) || []).length, 24);
  assert.match(html, /data-report="\/structural\/foundation-b4"/);
  assert.match(html, /Staaf 4/);
  assert.match(html, /Staaf 8/);
  assert.match(html, /groepsas/);
  assert.match(html, /data-drawing-sheet="\/cad\/d8"/);
  assert.doesNotMatch(html, /data-select="undefined"/);
});
test("source shear failure is visible and translated; no blanket pass or invented supplier capacity", () => {
  const p = fixture();
  setLanguagePreference("en", []);
  const html = renderStructuralSourceReports(
    p,
    "",
    "/structural/foundation-b10",
  );
  assert.match(html, /Shear does not comply/);
  for (const path of Object.keys(p.nodes).filter((k) =>
    k.startsWith("/calculations/cb21-lintel-"),
  )) {
    const translated = renderStructuralSourceReports(p, "", path);
    assert.doesNotMatch(
      translated,
      /Catnic latei|voldoet volgens tabel leverancier/,
    );
    assert.match(translated, /meets the supplier table requirements/);
  }
  assert.match(html, /0[.,]541/);
  assert.match(html, /0[.,]524/);
  const lintel = renderStructuralSourceReports(
    p,
    "",
    "/calculations/cb21-lintel-2000",
  );
  assert.match(lintel, /CN307 D/);
  assert.match(lintel, /8[.,]6/);
  assert.match(lintel, /not independently verified/);
  assert.doesNotMatch(lintel, /data-select="\/elements\//);
  setLanguagePreference("nl", []);
});
test("reject invalid references, nonfinite rows and station/combination corruption before rendering", () => {
  const p = fixture(),
    path = "/structural/foundation-b1";
  const base = p.nodes[path].attributes["openaec::structuralSourceReport"];
  for (const mutate of [
    (r: any) => r.modelRefs.push("/missing"),
    (r: any) => (r.payload.group.members[0].forces[0].vzKn = Infinity),
    (r: any) => (r.payload.group.members[0].forces[0].positionMm = 999999),
    (r: any) => (r.payload.group.members[0].forces[0].combination = "missing"),
    (r: any) => (r.payload.group.bending[0].source.pdfPage = 0),
    (r: any) => (r.payload.group.stationing.orderedMembers = []),
  ]) {
    const r = structuredClone(base);
    mutate(r);
    assert.throws(() => validateStructuralSourceReport(p, path, r));
  }
});

test("source-only report selection leaves the previous linked physical context", () => {
  const p = fixture(),
    id = "/elements/test";
  p.nodes[id] = { path: id, attributes: { "openaec::reference::elementRole": "component" } };
  const beam = p.nodes["/structural/foundation-b1"];
  beam.attributes["openaec::structuralSourceReport"].modelRefs = [id];
  p.links.push({ source: beam.path, target: id, relation: "reports" });
  const path = "/calculations/cb21-lintel-1000";
  assert.equal(selectionFor(p, path, id), path);
  const html = renderStructuralSourceReports(
    p,
    selectionFor(p, path, id),
    path,
  );
  assert.match(html, new RegExp('data-report="' + path + '"'));
  assert.match(html, /CN96 C/);
});
