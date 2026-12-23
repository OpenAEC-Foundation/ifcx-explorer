import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE || "playwright"
);
const out =
  process.env.STUDIO_TEST_OUTPUT || ".studio-dev/environmental-browser";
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
  window.__environmentalAcks = [];
  window.addEventListener("message", (e) => {
    if (
      e.data?.channel === "ocdraw-ocs" &&
      ["opened", "selected"].includes(e.data.status)
    )
      window.__environmentalAcks.push({
        status: e.data.status,
        documentId: e.data.documentId,
      });
  });
});
const report = {
  daylightRecords: 0,
  ventilationRecords: 0,
  rooms: [],
  nativeDrawings: [],
  languages: [],
  themes: [],
  errors,
};
const selectReport = async (kind, floor, num) => {
  await page.locator(`[data-calculation-view="${kind}"]`).click();
  const path = `/environmental/${kind}/${floor}/${num}`;
  await page.locator(`[data-environmental-report="${path}"]`).click();
  assert.equal(
    await page
      .locator("[data-environmental-detail]")
      .getAttribute("data-environmental-detail"),
    path,
  );
  return page.locator("[data-environmental-detail]");
};
try {
  const url = new URL(process.env.IFCX_VIEWER_URL || "http://127.0.0.1:5173/tests/package-harness.html");
  url.searchParams.set("cad-preload", "off");
  await page.goto(url.href);
  await page
    .locator("#message")
    .filter({ hasText: /gecontroleerd/ })
    .waitFor({ timeout: 120000 });
  await page.locator("#isolate").click();
  assert.equal(
    await page.locator("#isolate").getAttribute("aria-pressed"),
    "true",
  );
  await page.locator('[data-tab="checks"]').click();
  await page.locator('[data-calculation-view="daylight"]').click();
  report.daylightRecords = await page
    .locator("[data-environmental-report]")
    .count();
  assert.equal(report.daylightRecords, 11);
  for (const [kind, floor, num, room] of [
    ["daylight", "ground", "0.19", "0.19"],
    ["ventilation", "first", "1.14", "1.14"],
  ]) {
    const detail = await selectReport(kind, floor, num);
    assert.equal(
      await page.locator("#isolate").getAttribute("aria-pressed"),
      "true",
    );
    assert.ok(
      (await page.locator("#inspector").innerText()).includes(
        `/spaces/${room}`,
      ),
    );
    await detail.locator("details summary").click();
    await detail.screenshot({ path: `${out}/${kind}-${room}-nl-light.png` });
    const before = await page.evaluate(
      () =>
        window.__environmentalAcks.filter((m) => m.status === "selected")
          .length,
    );
    await detail.locator("[data-drawing-sheet]").click();
    await page
      .locator(".cad-status")
      .filter({ hasText: /IFCX geopend/ })
      .waitFor({ timeout: 150000 });
    await page.waitForFunction(
      (n) =>
        window.__environmentalAcks.filter((m) => m.status === "selected")
          .length > n,
      before,
      { timeout: 120000 },
    );
    assert.ok(
      (await page.locator("#inspector").innerText()).includes(
        `/spaces/${room}`,
      ),
    );
    report.nativeDrawings.push({
      room,
      sheet: await page.locator("#sheet").inputValue(),
      selectionAcknowledged: true,
    });
    await page.locator('[data-tab="checks"]').click();
    assert.ok(
      (
        await page
          .locator("[data-environmental-detail]")
          .getAttribute("data-environmental-detail")
      ).includes(num),
    );
    report.rooms.push(room);
  }
  await page.locator('[data-calculation-view="ventilation"]').click();
  report.ventilationRecords = await page
    .locator("[data-environmental-report]")
    .count();
  assert.equal(report.ventilationRecords, 23);
  await selectReport("ventilation", "ground", "07");
  assert.equal(
    await page
      .locator("[data-environmental-detail] [data-drawing-sheet]")
      .count(),
    0,
  );
  assert.ok(
    (await page.locator("#inspector").innerText()).includes("/spaces/1.14"),
  );
  await page.locator('[data-tab="spaces"]').click();
  await page.locator('#domain-content [data-select="/spaces/1.16"]').click();
  await page.locator('[data-tab="checks"]').click();
  assert.equal(
    await page
      .locator("[data-environmental-detail]")
      .getAttribute("data-environmental-detail"),
    "/environmental/ventilation/first/1.16",
  );
  const unknown = await selectReport("ventilation", "ground", "09");
  assert.match(await unknown.innerText(), /Niet opgegeven/);
  const plaza = await selectReport("daylight", "first", "1.16");
  assert.match(await plaza.innerText(), /30,15/);
  assert.match(await plaza.innerText(), /61,81/);
  await page.locator("#settings-open").click();
  await page.locator("#theme").selectOption("dark");
  await page.locator("#language").selectOption("en");
  await page.locator("#settings-close").click();
  await selectReport("ventilation", "ground", "02");
  assert.match(
    await page.locator("[data-environmental-detail]").innerText(),
    /Required airflow/,
  );
  assert.match(
    await page.locator("[data-environmental-detail]").innerText(),
    /Not demonstrated/,
  );
  await page
    .locator("[data-environmental-detail]")
    .screenshot({ path: `${out}/ventilation-en-dark.png` });
  await page.locator('[data-calculation-view="structure"]').click();
  assert.equal(await page.locator("[data-structural-report]").count(), 4);
  report.languages = ["nl", "en"];
  report.themes = ["light", "dark"];
  report.nativeAcks = await page.evaluate(() => window.__environmentalAcks);
  assert.deepEqual(errors, []);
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
