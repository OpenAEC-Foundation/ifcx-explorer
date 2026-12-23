import assert from "node:assert/strict";
import { mkdir, writeFile, readFile } from "node:fs/promises";
const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE || "playwright"
);
const out =
  process.env.STUDIO_TEST_OUTPUT || ".studio-dev/structural-expanded-browser";
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.STUDIO_BROWSER,
  headless: true,
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 1150 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.addInitScript(() => {
  localStorage.setItem("openaec-ifcx-language", "nl");
  localStorage.setItem("openaec-ifcx-theme", "light");
  window.__cadAcks = [];
  window.addEventListener("message", (e) => {
    if (
      e.data?.channel === "ocdraw-ocs" &&
      ["opened", "selected"].includes(e.data.status)
    )
      window.__cadAcks.push({
        status: e.data.status,
        documentId: e.data.documentId,
      });
  });
});
const report = {
  beams: [],
  nativeCadOpened: false,
  pilePreservedInDrawing: false,
  singleCalculationsTab: false,
  languages: [],
  themes: [],
  errors,
};
try {
  const url = new URL(process.env.IFCX_VIEWER_URL || "http://127.0.0.1:5173/tests/package-harness.html");
  url.searchParams.set("cad-preload", "off");
  await page.goto(url.href);
  await page
    .locator("#message")
    .filter({ hasText: /gecontroleerd/ })
    .waitFor({ timeout: 120000 });
  assert.equal(await page.locator('[data-tab="analysis"]').count(), 0);
  report.singleCalculationsTab = true;
  await page.locator('[data-tab="checks"]').click();
  for (const number of [1, 14, 16, 19]) {
    const data = JSON.parse(
      await readFile(
        new URL(
          `../crates/ifcx-reference/data/structural-b${number}.json`,
          import.meta.url,
        ),
        "utf8",
      ),
    );
    const path = `/structural/foundation-b${number}`;
    await page
      .locator(`#domain-content [data-structural-report="${path}"]`)
      .click();
    assert.equal(
      await page.locator("[data-report]").getAttribute("data-report"),
      path,
    );
    const text = await page.locator("[data-report]").innerText();
    assert.ok(text.includes(`balk ${number}`));
    assert.ok(text.includes(`bronstaaf ${data.sourceMemberNumber}`));
    const fmt = (n) =>
      new Intl.NumberFormat("nl-NL", { maximumFractionDigits: 3 }).format(n);
    assert.ok(text.includes(fmt(data.lengthMm)));
    assert.ok(text.includes(fmt(data.modelExtentMm)));
    assert.ok(
      text.includes(`${data.coverage.torsionAdditionalLongitudinalMm2} mm²`),
    );
    const pile = data.supports[0].element;
    // The accessible diagram and mouse controls must preserve the same report context.
    const diagram = page.locator(`g[data-select="${pile}"]`);
    await diagram.focus();
    await page.keyboard.press("Enter");
    assert.ok((await page.locator("#inspector").innerText()).includes(pile));
    assert.equal(
      await page.locator("[data-report]").getAttribute("data-report"),
      path,
    );
    const before = await page.evaluate(
      () => window.__cadAcks.filter((m) => m.status === "selected").length,
    );
    await page.locator("[data-report] [data-drawing-sheet]").click();
    await page
      .locator(".cad-status")
      .filter({ hasText: /IFCX geopend/ })
      .waitFor({ timeout: 150000 });
    await page.waitForFunction(
      (n) => window.__cadAcks.filter((m) => m.status === "selected").length > n,
      before,
      { timeout: 120000 },
    );
    assert.equal(await page.locator("#sheet").inputValue(), "/cad/d8");
    assert.ok((await page.locator("#inspector").innerText()).includes(pile));
    await page.locator('[data-tab="checks"]').click();
    assert.equal(
      await page.locator("[data-report]").getAttribute("data-report"),
      path,
    );
    await page
      .locator("[data-report]")
      .screenshot({ path: `${out}/beam-${number}-nl.png` });
    if (number === 19) {
      assert.ok(text.includes("8.565"));
      assert.ok(text.includes("-33,7"));
      assert.ok(text.includes("-16,9"));
    }
    report.beams.push({
      number,
      sourceMember: data.sourceMemberNumber,
      supports: data.supports.length,
      bendingRows: data.bending.length,
      selectedPile: pile,
      sourcePages: data.outputPages.bending,
      nativeSelectionAcknowledged: true,
    });
  }
  const frame = page.locator("#cad-panel iframe");
  assert.equal(await frame.count(), 1);
  report.nativeCadOpened = true;
  report.pilePreservedInDrawing = true;
  await page.locator("#settings-open").click();
  await page.locator("#theme").selectOption("dark");
  await page.locator("#language").selectOption("en");
  await page.locator("#settings-close").click();
  const en = await page.locator("[data-report]").innerText();
  assert.ok(en.includes("Foundation · beam 19"));
  assert.ok(en.includes("source member 21"));
  assert.ok(en.includes("PDF p. 83"));
  assert.ok(en.includes("29 mm²"));
  await page
    .locator("[data-report]")
    .screenshot({ path: `${out}/beam-19-en-dark.png` });
  report.languages = ["nl", "en"];
  report.themes = ["light", "dark"];
  assert.deepEqual(errors, []);
  report.nativeAcks = await page.evaluate(() => window.__cadAcks);
  await writeFile(`${out}/report.json`, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
} catch (e) {
  await page.screenshot({ path: `${out}/failure.png` });
  console.error(e);
  console.error(
    await page
      .locator("#message")
      .innerText()
      .catch(() => ""),
  );
  process.exitCode = 1;
} finally {
  await browser.close();
}
