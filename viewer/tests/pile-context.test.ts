import { test } from "node:test";
import assert from "node:assert/strict";
import { existingPiles } from "../src/studios/pile-context.ts";
import { studioSelection } from "../src/studios/selection.ts";
const p: any = {
  nodes: {
    "/elements/existing": {
      path: "/elements/existing",
      attributes: {
        "bsi::ifc::class": { code: "IfcPile" },
        "openaec::pile": { status: "existing" },
        "openaec::label": "Type 2 Bestaand",
        "usd::usdgeom::mesh": {
          points: [
            [2, 3, -8],
            [2.2, 3.2, -2],
          ],
        },
      },
    },
  },
  links: [],
};
test("existing pile context uses original identity, mm position and unknown engineering values", () => {
  const [e] = existingPiles(p);
  assert.equal(e.id, "/elements/existing");
  assert.equal(e.x_mm, 2100);
  assert.equal(e.y_mm, 3100);
  assert.equal(e.status, "existing");
  assert.equal(e.design_load_kn, null);
  assert.equal(e.bearing_capacity_kn, null);
  assert.deepEqual(studioSelection(p, e.id, "pile"), {
    app: "pile",
    selection: { ids: [e.id] },
  });
});
test("existing pile without valid source position cannot silently acquire a fake position", () => {
  const bad = structuredClone(p);
  bad.nodes["/elements/existing"].attributes["usd::usdgeom::mesh"].points = [];
  assert.throws(() => existingPiles(bad), /position|positie/i);
});
