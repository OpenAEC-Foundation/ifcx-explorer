import { elementShape } from "../src/placement.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  physicalObjects,
  relatedObjects,
  costTotal,
  triangles,
  selectionFor,
  validateProjection,
  filteredObjects,
} from "../src/project.ts";
import { elementDetails } from "../src/model-elements.ts";
const wasm = await import("../generated/ifcx_wasm.js");
await wasm.default({
  module_or_path: readFileSync(
    new URL("../generated/ifcx_wasm_bg.wasm", import.meta.url),
  ),
});
const project = JSON.parse(
  wasm.load_project_zip(
    readFileSync(
      new URL(
        "../../crates/ifcx-reference/tests/fixtures/entrance.ifcx.zip",
        import.meta.url,
      ),
    ),
  ),
);
test("hostile resealed package cannot supply executable SVG values", () => {
  const hostile = JSON.parse(
    wasm.load_project_zip(
      readFileSync(
        new URL("fixtures/hostile-length.ifcx.zip", import.meta.url),
      ),
    ),
  );
  assert.throws(() => validateProjection(hostile), /lengthMm/);
});
test("domain projection rejects wrong-kind endpoints and malformed coordinates before replacement", () => {
  validateProjection(project);
  const wrong = JSON.parse(
    wasm.load_project_zip(
      readFileSync(
        new URL("fixtures/wrong-endpoint.ifcx.zip", import.meta.url),
      ),
    ),
  );
  assert.throws(() => validateProjection(wrong), /analysisNode/);
  const coordinates = structuredClone(project);
  coordinates.nodes["/analysis/n1"].attributes[
    "openaec::analysisNode"
  ].position = [];
  assert.throws(() => validateProjection(coordinates), /position/);
  const quantity = structuredClone(project);
  quantity.nodes["/cost/beam"].attributes["openaec::cost"].quantity =
    "/model/beam";
  assert.throws(() => validateProjection(quantity), /quantity/);
});
test("a placement moves the mesh; one above a drawing is refused, not drawn in the wrong place", () => {
  const transform = {
    transform: [
      [1, 0, 0, 0],
      [0, 1, 0, 0],
      [0, 0, 1, 0],
      [9, 0, 0, 1],
    ],
  };
  const placedAt = (path: string) => {
    const p = structuredClone(project);
    p.nodes[path].attributes["usd::xformop"] = transform;
    return p;
  };
  for (const path of ["/model/beam", "/project"]) {
    const moved = placedAt(path);
    validateProjection(moved);
    assert.deepEqual(
      elementShape(moved, "/model/beam")!.points,
      elementShape(project, "/model/beam")!.points.map(([x, y, z]) => [x + 9, y, z]),
    );
  }
  const line = Object.values(project.nodes).find((n) => n.attributes["ifccad::geom::lineSegment"])!;
  assert.throws(() => validateProjection(placedAt(line.path)), /plaatsing usd::xformop van ifccad::/);
});
test("one physical beam with two analytical segments", () => {
  assert.equal(physicalObjects(project).length, 2);
  assert.equal(relatedObjects(project, "/model/beam", "analyses").length, 2);
  assert.equal(relatedObjects(project, "/model/beam", "depicts").length, 1);
});
test("budget counts physical quantities once", () => {
  assert.equal(costTotal(project), 1272.3);
});
test("shared activity and source preserve current physical selection", () => {
  assert.equal(
    selectionFor(project, "/planning/steel", "/model/column"),
    "/model/column",
  );
  assert.equal(
    selectionFor(project, "/sources/structure", "/model/column"),
    "/model/column",
  );
  assert.equal(
    selectionFor(project, "/analysis/m2", "/model/column"),
    "/model/beam",
  );
});
test("supported triangles and explicit bad-shape failures", () => {
  for (const n of physicalObjects(project)) {
    assert.ok(triangles(n).indices.length > 0);
  }
  assert.throws(
    () =>
      triangles({
        path: "/bad",
        attributes: {
          "usd::usdgeom::mesh": {
            points: [[0, 0, 0]],
            faceVertexIndices: [2, 3, 4],
          },
        },
      }),
    /index/i,
  );
  assert.throws(() => triangles({ path: "/missing", attributes: {} }), /mesh/i);
});
test("Rust WASM loader accepts fresh package and rejects invalid ZIP", () => {
  assert.equal(project.warnings.length, 0);
  assert.throws(
    () => wasm.load_project_zip(new Uint8Array([1, 2, 3])),
    /ZIP|zip/,
  );
});

test("real resealed package with null system cannot replace the valid model", () => {
  const malformed = JSON.parse(
    wasm.load_project_zip(
      readFileSync(new URL("fixtures/null-system.ifcx.zip", import.meta.url)),
    ),
  );
  assert.throws(() => validateProjection(malformed), /viewer-invoer/);
});

test("complete published six-sheet OCS session transfers metadata once and supplies exact CAD bytes lazily", () => {
  const session = new wasm.ProjectSession(
    readFileSync(
      new URL("../../examples/reference-school.ifcx.zip", import.meta.url),
    ),
  );
  try {
    const full = JSON.parse(session.browser_project());
    assert.equal(Object.keys(full.cadSources).length, 6);
    assert.deepEqual(Object.keys(full.cadSources).sort(), [
      "/cad/d1",
      "/cad/d2",
      "/cad/d3",
      "/cad/d7",
      "/cad/d8",
      "/cad/d9",
    ]);
    assert.ok(
      Object.values(full.cadSources).every((source: any) => source.rich),
    );
    for (const descriptor of Object.values(full.cadSources))
      assert.equal(Object.hasOwn(descriptor as object, "data"), false);
    assert.doesNotThrow(() => validateProjection(full));
    assert.equal(physicalObjects(full).length, 2848);
    assert.equal(Object.keys(full.nodes).length, 85669);
    assert.equal(
      Object.values(full.nodes).filter(
        (n: any) => n.attributes["openaec::environmentalReport"],
      ).length,
      34,
    );
    assert.ok(full.nodes["/structural/foundation-b1"]);
    assert.equal(full.nodes["/analysis/m1"], undefined);
    assert.ok(!Object.values(full.nodes).some((n: any) => "openaec::element" in n.attributes));
    assert.equal(full.links.filter((l: any) => l.relation === "quantifies").length, 2746);
    assert.equal(full.links.filter((l: any) => l.relation === "costs").length, 2703);
    const beam = full.nodes[full.nodes["/structural/foundation-b1"].attributes["openaec::structuralReport"].element];
    const details = elementDetails(full, beam);
    assert.ok(details?.storey);
    assert.ok(filteredObjects(full, { storey: details.storey }).includes(beam));
    assert.ok(details.materials.length);
    assert.ok(relatedObjects(full, beam.path, "reports").length);
    assert.equal(full.warnings.length, 0);
    const source = JSON.parse(session.cad_source("/cad/d1"));
    assert.equal(source.sha256, full.cadSources["/cad/d1"].sha256);
    assert.deepEqual(
      Buffer.from(source.data, "base64"),
      readFileSync(
        new URL(
          "../../examples/reference-school/drawings/ground.ifcx",
          import.meta.url,
        ),
      ),
    );
    assert.throws(() => session.browser_project());
  } finally {
    session.free();
  }
});

test("mixed namespaced and legacy activity records retain predecessor links", () => {
  const mixed = structuredClone(project);
  const activity = mixed.nodes["/planning/steel"].attributes;
  activity["openaec::planning::activity"] = activity["openaec::activity"];
  delete activity["openaec::activity"];
  validateProjection(mixed);
  activity["openaec::activity"] = { ...activity["openaec::planning::activity"], status: "conflict" };
  assert.throws(() => validateProjection(mixed), /gebruik één attribuut.*openaec::planning::activity/);
});
