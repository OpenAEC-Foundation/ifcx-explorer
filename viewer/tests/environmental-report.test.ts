import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setLanguagePreference } from "../src/i18n/language.ts";
import { selectionFor } from "../src/project.ts";
import type { Project } from "../src/project.ts";
test("room selection retains room identity instead of the previous physical object", () => {
  const p: any = {
    nodes: {
      "/spaces/1.16": {
        path: "/spaces/1.16",
        attributes: { "openaec::space": {} },
      },
    },
    links: [],
  };
  assert.equal(
    selectionFor(p, "/spaces/1.16", "/elements/old"),
    "/spaces/1.16",
  );
});
test("source daylight and ventilation values retain rounding, missing occupancy and ambiguous scope", () => {
  const data = JSON.parse(
    readFileSync(
      new URL(
        "../../crates/ifcx-reference/data/environmental.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  assert.equal(
    data.reports.filter((r: any) => r.kind === "daylight").length,
    11,
  );
  assert.equal(
    data.reports.filter((r: any) => r.kind === "ventilation").length,
    23,
  );
  const day = data.reports.find(
    (r: any) => r.kind === "daylight" && r.sourceNumber === "0.16",
  );
  assert.equal(day.equivalentM2, 8.36);
  assert.equal(
    Math.round(day.windows.reduce((s: number, w: any) => s + w.aeM2, 0) * 100) /
      100,
    8.37,
  );
  const plaza = data.reports.find(
    (r: any) => r.kind === "daylight" && r.sourceNumber === "1,16",
  );
  assert.equal(plaza.areaM2, 30.15);
  assert.equal(plaza.room, "/spaces/1.16");
  assert.equal(plaza.mappingStatus, "review-required");
  const berg = data.reports.find(
    (r: any) => r.kind === "ventilation" && r.sourceNumber === "09",
  );
  assert.equal(berg.persons, undefined);
  assert.equal(berg.requiredFlowDm3S, 19.1);
  for (const number of ["07", "1.10", "1.12", "1.17"]) {
    const r = data.reports.find(
      (r: any) => r.kind === "ventilation" && r.sourceNumber === number,
    );
    assert.equal(r.room, undefined);
    assert.equal(r.mappingStatus, "unmapped");
  }
  const concierge = data.reports.find(
    (r: any) => r.kind === "ventilation" && r.sourceNumber === "02",
  );
  assert.equal(concierge.room, "/spaces/0.19");
  assert.equal(concierge.requiredFlowDm3S, 13);
  assert.deepEqual(
    data.balance.floors.map((f: any) => f.sourceTotalDm3S),
    [1050, 1105],
  );
});

async function fixture() {
  const curated = JSON.parse(
    readFileSync(
      new URL(
        "../../crates/ifcx-reference/data/environmental.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  const nodes: any = {
    "/sources/building-physics": {
      path: "/sources/building-physics",
      attributes: { "openaec::source": { pages: [6, 7, 8, 9, 10, 11] } },
    },
  };
  const links: any[] = [];
  nodes["/cad/d1"] = {
    path: "/cad/d1",
    attributes: { "openaec::drawing": {} },
  };
  nodes["/binding"] = {
    path: "/binding",
    attributes: { "openaec::drawingRef": "/cad/d1" },
  };
  links.push({
    source: "/binding",
    target: "/spaces/1.16",
    relation: "depicts",
  });
  for (const storey of ["/storeys/ground", "/storeys/first"])
    nodes[storey] = { path: storey, attributes: { "openaec::spatial": {} } };
  for (const [index, r] of curated.reports.entries()) {
    const path = "/report/" + index;
    nodes[path] = {
      path,
      attributes: { "openaec::environmentalReport": structuredClone(r) },
    };
    if (r.room) {
      nodes[r.room] = {
        path: r.room,
        attributes: {
          "openaec::space": {
            storey: r.storey,
            areaM2: r.room === "/spaces/1.16" ? 61.81 : r.areaM2,
            number: r.room.split("/").pop(),
          },
          "openaec::label": r.sourceName,
        },
      };
      links.push({ source: path, target: r.room, relation: "reports" });
    }
  }
  nodes["/environmental/ventilation-balance"] = {
    path: "/environmental/ventilation-balance",
    attributes: { "openaec::ventilationBalance": curated.balance },
  };
  return {
    nodes,
    links,
    warnings: [],
    manifest: { projectId: "test" },
    documents: [],
  } as Project;
}
test("validates sources, rooms, finite inputs and absent occupancy without recalculation", async () => {
  const { validateEnvironmentalReport, validateVentilationBalance } =
    await import("../src/environmental-report.ts");
  const p = await fixture();
  for (const n of Object.values(p.nodes))
    if (n.attributes["openaec::environmentalReport"])
      validateEnvironmentalReport(
        p,
        n.path,
        n.attributes["openaec::environmentalReport"],
      );
  validateVentilationBalance(
    p,
    p.nodes["/environmental/ventilation-balance"].attributes[
      "openaec::ventilationBalance"
    ],
  );
  const n = p.nodes["/report/0"];
  for (const mutate of [
    (r: any) => (r.room = "/missing"),
    (r: any) => (r.areaM2 = NaN),
    (r: any) => (r.page = 100),
    (r: any) => (r.mappingStatus = "unmapped"),
    (r: any) => (r.windows[0].count = -1),
  ]) {
    const r = structuredClone(n.attributes["openaec::environmentalReport"]);
    mutate(r);
    assert.throws(() => validateEnvironmentalReport(p, n.path, r));
  }
  const v = p.nodes["/report/11"].attributes["openaec::environmentalReport"];
  const invalid = structuredClone(v);
  invalid.persons = -1;
  assert.throws(() => validateEnvironmentalReport(p, "/report/11", invalid));
});
test("room overview links reports without assigning unrelated calculations and renders NL/EN safely", async () => {
  const { renderEnvironmentalReports } = await import(
    "../src/environmental-report.ts"
  );
  const p = await fixture();
  setLanguagePreference("nl", ["nl"]);
  let html = renderEnvironmentalReports(p, "daylight", "/spaces/1.16");
  assert.match(html, /61,81/);
  assert.match(html, /30,15/);
  assert.match(html, /data-drawing-sheet/);
  assert.match(html, /Daglicht/);
  html = renderEnvironmentalReports(p, "ventilation", "/spaces/1.16");
  assert.match(html, /Benodigd debiet/);
  assert.match(html, /Niet aangetoond/);
  html = renderEnvironmentalReports(p, "daylight", "/elements/unknown");
  assert.doesNotMatch(html, /data-environmental-detail=/);
  setLanguagePreference("en", ["en"]);
  html = renderEnvironmentalReports(p, "ventilation", "/spaces/0.19");
  assert.match(html, /Required airflow/);
  assert.match(html, /Not demonstrated/);
  p.nodes["/report/0"].attributes["openaec::environmentalReport"].sourceName =
    "<img src=x onerror=alert(1)>";
  html = renderEnvironmentalReports(p, "daylight", "/spaces/0.19");
  assert.doesNotMatch(html, /<img/);
  assert.match(html, /&lt;img/);
  setLanguagePreference("nl", ["nl"]);
});

test("CAD room annotation keeps the linked room identity", () => {
  const p: any = {
    nodes: {
      "/cad/text": { path: "/cad/text", attributes: {} },
      "/spaces/0.19": {
        path: "/spaces/0.19",
        attributes: { "openaec::space": {} },
      },
    },
    links: [
      { source: "/cad/text", target: "/spaces/0.19", relation: "depicts" },
    ],
  };
  assert.equal(selectionFor(p, "/cad/text", "/elements/old"), "/spaces/0.19");
});

test("display uses record source/date and escapes source metadata", async () => {
  const { renderEnvironmentalReports } = await import(
    "../src/environmental-report.ts"
  );
  const p = await fixture();
  p.nodes["/report/0"].attributes["openaec::environmentalReport"].date =
    "2024-06-01";
  p.nodes["/sources/building-physics"].attributes["openaec::source"].document =
    "<test report>";
  const html = renderEnvironmentalReports(p, "daylight", "/spaces/0.19");
  assert.match(html, /2024-06-01/);
  assert.match(html, /&lt;test report&gt;/);
  assert.doesNotMatch(html, /27-10-2023/);
});

test("room drawing destinations include actual room annotations, deduplicated per sheet", async () => {
  const { drawingTargets } = await import("../src/project.ts");
  const p: any = {
    nodes: {
      "/spaces/0.19": {
        path: "/spaces/0.19",
        attributes: { "openaec::space": {} },
      },
      "/cad/d1": { path: "/cad/d1", attributes: { "openaec::drawing": {} } },
      "/text1": {
        path: "/text1",
        attributes: { "openaec::drawingRef": "/cad/d1" },
      },
      "/text2": {
        path: "/text2",
        attributes: { "openaec::drawingRef": "/cad/d1" },
      },
    },
    links: [
      { source: "/text1", target: "/spaces/0.19", relation: "annotates" },
      { source: "/text1", target: "/spaces/0.19", relation: "depicts" },
      { source: "/text2", target: "/spaces/0.19", relation: "annotates" },
    ],
  };
  assert.deepEqual(drawingTargets(p, "/spaces/0.19"), [
    { sheet: "/cad/d1", entities: ["/text1", "/text2"] },
  ]);
});

test("linked ventilation title identifies the model room while original source number stays secondary", async () => {
  const { renderEnvironmentalReports } = await import(
    "../src/environmental-report.ts"
  );
  const p = await fixture();
  setLanguagePreference("en", []);
  const node = Object.values(p.nodes).find(
    (n: any) =>
      n.attributes["openaec::environmentalReport"]?.kind === "ventilation" &&
      n.attributes["openaec::environmentalReport"].room === "/spaces/0.16",
  )!;
  p.nodes["/spaces/0.16"].attributes["openaec::label"] =
    "0.16 · Groepsruimte 7";
  const before = JSON.stringify(p);
  const html = renderEnvironmentalReports(
    p,
    "ventilation",
    "/spaces/0.16",
    node.path,
  );
  assert.match(html, /<h3>0\.16 · Classroom 7<\/h3>/);
  assert.match(html, /Source record[^<]*10/);
  assert.equal(JSON.stringify(p), before);
  setLanguagePreference("nl", []);
});
