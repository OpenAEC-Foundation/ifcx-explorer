import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  calcSheetChecksFor,
  readCalcSheetDocument,
  renderCalcSheetChecks,
  unitText,
} from "../src/calcsheet-check.ts";
import { setLanguagePreference } from "../src/i18n";

const BEAM = "/elements/0900886be4fa5a0fab2c5a3b2c6282be";
const fixture = (name: string) =>
  readFileSync(new URL(`fixtures/${name}`, import.meta.url), "utf8");
// Saved by CalcSheet: M_Ed 180 kNm, then opened, M_Ed changed to 240 kNm and saved.
const original = fixture("calcsheet-foundation-beam.ifccalculation");
const edited = fixture("calcsheet-foundation-beam-edited.ifccalculation");

test("the linked beam is a foundation beam of the reference model", () => {
  const model = JSON.parse(
    readFileSync(
      new URL(
        "../../examples/reference-school/models/foundation.ifcx",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  const beam = model.data.find((n: any) => n.path === BEAM);
  assert.equal(beam?.attributes["bsi::ifc::class"]?.code, "IfcBeam");
  assert.equal(beam?.attributes["openaec::reference::category"], "Fundering");
});

test("selecting the beam resolves its saved CalcSheet check", () => {
  const [check, ...rest] = calcSheetChecksFor(
    readCalcSheetDocument(original),
    BEAM,
  );
  assert.equal(rest.length, 0);
  assert.equal(check.status, "pass");
  assert.equal(check.sourceStatus, "voldoet");
  assert.equal(check.standard, "EN 1992-1-1");
  assert.ok(Math.abs(check.unityCheck! - 0.8115) < 0.0005);
  assert.deepEqual(
    check.inputs.find((i) => i.name === "M_Ed"),
    { name: "M_Ed", value: "180", unit: "kN*m" },
  );
});

test("reloading the edited file shows the new outcome for the same beam and sheet", () => {
  const before = calcSheetChecksFor(readCalcSheetDocument(original), BEAM)[0];
  const after = calcSheetChecksFor(readCalcSheetDocument(edited), BEAM)[0];
  assert.equal(after.sheet, before.sheet);
  assert.equal(after.status, "fail");
  assert.ok(Math.abs(after.unityCheck! - 240 / 221.8) < 0.001);
  assert.equal(after.inputs.find((i) => i.name === "M_Ed")?.value, "240");
});

test("both CalcSheet links resolve: the sheet's element list and the element's back reference", () => {
  const viaSheet = JSON.parse(original);
  viaSheet.data = viaSheet.data.filter((n: any) => n.path !== BEAM);
  assert.equal(
    calcSheetChecksFor(readCalcSheetDocument(JSON.stringify(viaSheet)), BEAM)
      .length,
    1,
  );
  const viaElement = JSON.parse(original);
  for (const n of viaElement.data)
    delete n.attributes?.["ocss::blad::elementen"];
  assert.equal(
    calcSheetChecksFor(readCalcSheetDocument(JSON.stringify(viaElement)), BEAM)
      .length,
    1,
  );
  assert.deepEqual(
    calcSheetChecksFor(readCalcSheetDocument(original), "/elements/other"),
    [],
  );
});

test("not checked is never shown as passing", () => {
  for (const status of [
    "geen_oordeel",
    "niet_doorgerekend",
    "onbekend",
    undefined,
  ]) {
    const doc = JSON.parse(original);
    const sheet = doc.data.find(
      (n: any) => n.attributes?.["ocss::blad::uitkomst"],
    );
    if (status === undefined)
      delete sheet.attributes["ocss::blad::uitkomst"].status;
    else sheet.attributes["ocss::blad::uitkomst"].status = status;
    const [check] = calcSheetChecksFor(
      readCalcSheetDocument(JSON.stringify(doc)),
      BEAM,
    );
    assert.equal(check.status, "unchecked", String(status));
    setLanguagePreference("nl", ["nl"]);
    const html = renderCalcSheetChecks([check], "x.ifccalculation");
    assert.match(html, /Niet getoetst/);
    assert.doesNotMatch(html, />Voldoet</);
  }
});

test("rendering shows standard, UC, status and units, escaped", () => {
  setLanguagePreference("nl", ["nl"]);
  const doc = readCalcSheetDocument(edited);
  const html = renderCalcSheetChecks(
    calcSheetChecksFor(doc, BEAM),
    "<proef>.ifccalculation",
  );
  assert.match(html, /EN 1992-1-1/);
  assert.match(html, /1,08/);
  assert.match(html, /Voldoet niet/);
  assert.match(html, /240 kN·m/);
  assert.match(html, /&lt;proef&gt;/);
  setLanguagePreference("en", ["en"]);
  assert.match(
    renderCalcSheetChecks(calcSheetChecksFor(doc, BEAM), "x"),
    /Fails/,
  );
  assert.match(renderCalcSheetChecks([], "x"), /No CalcSheet check/);
  setLanguagePreference("nl", ["nl"]);
  assert.equal(unitText("mm^2"), "mm²");
});

test("a file without a CalcSheet project is refused", () => {
  assert.throws(() => readCalcSheetDocument("{"), /geen JSON/);
  assert.throws(
    () =>
      readCalcSheetDocument(
        JSON.stringify({ header: { ifcxVersion: "ifcx_alpha" }, data: [] }),
      ),
    /ocss::project/,
  );
});
