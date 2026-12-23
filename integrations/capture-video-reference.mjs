import {
  englishVideoPreferences,
  captureEnglishCad,
} from "./demo-cad-capture.mjs";
import assert from "node:assert/strict";
import { mkdir, writeFile, readFile } from "node:fs/promises";
const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE || "playwright"
);
const out = process.env.STUDIO_TEST_OUTPUT || "docs/media/video-reference-2026-11-06";
await mkdir(out, { recursive: true });
const debug = ".studio-dev/video-reference-debug";
await mkdir(debug, { recursive: true });
const beam = "/elements/af985e46c47254ef82e212d9aaf52181",
  room = "/spaces/0.16";
const browser = await chromium.launch({
  executablePath: process.env.STUDIO_BROWSER,
  headless: true,
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({
  viewport: { width: 1920, height: 1080 },
  deviceScaleFactor: 2,
  locale: "en-US",
  acceptDownloads: true,
});
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.addInitScript(englishVideoPreferences);
await page.addInitScript(() => {
  localStorage.setItem("openaec-ifcx-language", "en");
  localStorage.setItem("openaec-ifcx-theme", "light");
  window.cadAcks = [];
  window.addEventListener("message", (e) => {
    if (e.data?.channel === "ocdraw-ocs") window.cadAcks.push(e.data.status);
  });
});
const report = { beam, room, themes: [], errors };
const shot = async (name, selector) => {
  console.log("Capturing",name);
  await page.locator(selector).screenshot({ path: `${out}/${name}.png` });
};
const openStudio = async (app) => {
  await page.waitForFunction(
    (app) =>
      document.querySelector(`[data-studio-pane="${app}"]`)?.dataset.loaded ===
      "true",
    app,
    { timeout: 150000 },
  );
  const el = await page
    .locator(`[data-studio-pane="${app}"] iframe`)
    .elementHandle();
  return el.contentFrame();
};
try {
  await page.goto(
    (process.env.IFCX_VIEWER_URL || "http://127.0.0.1:5173/tests/package-harness.html") +
      "?cad-preload=off",
  );
  await page
    .locator("#message")
    .filter({ hasText: /elements validated/ })
    .waitFor({ timeout: 150000 });
  await page.keyboard.press("Escape");
  const zoom = async delta => {await page.locator("#viewport canvas").hover(); await page.mouse.wheel(0,delta); await page.waitForTimeout(400);};
  await zoom(-650);
  await shot("01-building", ".viewport-wrap");
  await page.screenshot({path:`${out}/01-building-full.png`});
  await page.locator('[data-tab="checks"]').click();
  await page
    .locator('[data-structural-report="/structural/foundation-b1"]')
    .click();
  assert.equal(
    await page.locator("#inspector h2").innerText(),
    "Foundation beam 1",
  );
  await page.locator("#category").selectOption("Fundering");
  await page.locator("#piles").check();
  await page.locator("#focus").click();
  await zoom(220);
  await shot("02-foundation-beam", ".viewport-wrap");
  await page.screenshot({path:`${out}/02-foundation-beam-full.png`});
  await shot("04-beam-loads", ".structural-member");
  await page.locator('#inspector [data-studio-relation="costs"]').click();
  const calc = await openStudio("calc");
  await calc
    .locator(".grid-cell.active")
    .filter({ hasText: "Foundation beam 1" })
    .waitFor({ timeout: 30000 });
  await calc.getByText("File", { exact: true }).first().waitFor();
  const selected = await calc.locator(".grid-cell.active").innerText();
  assert.ok(selected.includes("Foundation beam 1"));
  await calc.evaluate(() => (window.__retainedDemo = "retained"));
  await writeFile(
    `${debug}/calc-layout.json`,
    JSON.stringify(
      await calc.evaluate(() => ({
        scrollY: window.scrollY,
        height: innerHeight,
        docHeight: document.documentElement.scrollHeight,
        scrolls: [...document.querySelectorAll("*")]
          .filter((e) => e.scrollTop > 0)
          .map((e) => ({
            tag: e.tagName,
            cls: e.className,
            top: e.scrollTop,
            clientHeight: e.clientHeight,
            scrollHeight: e.scrollHeight,
          })),
      })),
      null,
      2,
    ),
  );
  assert.ok(
    await calc.evaluate(
      () => document.documentElement.scrollHeight <= innerHeight + 2,
    ),
    "Calc frame must keep its header and grid in the host viewport",
  );
  const rowVisible = await calc.evaluate(() => {
    const a = document
      .querySelector(".grid-cell.active")
      .getBoundingClientRect();
    const b = document.querySelector(".cost-grid").getBoundingClientRect();
    return a.top >= b.top + 50 && a.bottom <= b.bottom - 25;
  });
  assert.ok(
    rowVisible,
    "Linked budget row must remain clear of sticky column headers and totals",
  );
  assert.match(await page.locator('[data-studio-pane="calc"] [data-studio-context]').innerText(), /Foundation beam 1/);
  await page.locator('[data-studio-pane="calc"] [data-embedded-expand]').click();
  await calc.getByText("Imported IFCX", {exact:false}).first().waitFor({timeout:10000});
  await shot("05-beam-cost", '[data-studio-pane="calc"]');
  await page.screenshot({path:`${out}/05-beam-cost-full.png`});
  const downloadPromise = page.waitForEvent("download");
  await page
    .locator('[data-studio-pane="calc"] [data-embedded-export]')
    .click();
  const download = await downloadPromise;
  await download.saveAs(`${debug}/calc-native.json`);
  const data = JSON.parse(await readFile(`${debug}/calc-native.json`, "utf8")),
    rows = data.items.filter((n) => n.rowType === "begrotingspost");
  assert.equal(rows.length, 2703);
  const total = rows.reduce((sum, n) => sum + n.total, 0);
  assert.equal(Math.round(total * 100), 39744312);
  assert.ok(
    rows
      .find((n) => n.description === "Foundation beam 1")
      .notes.includes(beam),
  );
  const beamCost = rows.find(n => n.description === "Foundation beam 1");
  assert.equal(beamCost.quantityOrigin.source, "ifcx");
  assert.equal(beamCost.quantity, 2.1624);
  assert.equal(Math.round((beamCost.unitPrice ?? beamCost.price) * 100), 45000);
  assert.equal(beamCost.total, 973.08);
  assert.ok(beamCost.quantityLink == null);
  report.calc = {
    sourceSnapshot: beamCost.quantityOrigin,
    unitPrice: beamCost.unitPrice ?? beamCost.price, amount: beamCost.total,
    rows: rows.length,
    total: Number(total.toFixed(2)),
    selected,
  };
  await page.locator('[data-studio-pane="calc"] [data-embedded-expand]').click();
  await page.locator('#inspector [data-studio-relation="schedules"]').click();
  const planner = await openStudio("planner");
  await planner.getByText("File", { exact: true }).first().waitFor();
  assert.equal(await planner.locator("html").getAttribute("lang"), "en");
  report.studioLanguages = { calc: "en", planner: "en" };
  await page.waitForFunction(
    () =>
      !!document.querySelector('[data-studio-pane="planner"]')?.dataset
        .selection,
    null,
    { timeout: 60000 },
  );
  await planner.locator('[data-ifcx-linked-context]').waitFor();
  assert.match(await page.locator('[data-studio-pane="planner"] [data-studio-context]').innerText(), /Foundation beam 1/);
  await page.locator('[data-studio-pane="planner"] [data-embedded-expand]').click();
  await shot("06-beam-planning", '[data-studio-pane="planner"]');
  await page.screenshot({path:`${out}/06-beam-planning-full.png`});
  report.plannerSelection = await page
    .locator('[data-studio-pane="planner"]')
    .getAttribute("data-selection");
  await page.locator('[data-studio-pane="planner"] [data-embedded-expand]').click();
  await page.locator('[data-tab="spaces"]').click();
  await page.locator(`#domain-content [data-select="${room}"]`).first().click();
  assert.match(await page.locator("#inspector h2").innerText(), /0.16/);
  await page.locator("#piles").uncheck();
  await zoom(250);
  await shot("07-room", ".viewport-wrap");
  await page.screenshot({path:`${out}/07-room-full.png`});
  await page.locator('[data-tab="checks"]').click();
  await page.locator('[data-calculation-view="daylight"]').click();
  const daylight = page.locator('[data-environmental-report="/environmental/daylight/ground/0.16"]');
  if (await daylight.isVisible()) await daylight.click();
  else assert.equal(await daylight.getAttribute("aria-current"), "true");
  await shot("08-room-daylight", "[data-environmental-detail]");
  await page.locator('[data-calculation-view="ventilation"]').click();
  const env = JSON.parse(
    await readFile(
      new URL(
        "../examples/reference-school/analysis/building-physics.ifcx",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  const ventPath = env.data.find(
    (n) =>
      n.attributes["openaec::environmentalReport"]?.kind === "ventilation" &&
      n.attributes["openaec::environmentalReport"]?.room === room,
  ).path;
  const vent = page.locator(`[data-environmental-report="${ventPath}"]`);
  if (await vent.isVisible()) await vent.first().click();
  else if(await vent.count()) assert.equal(await vent.getAttribute("aria-current"), "true");
  else throw Error("Ventilation report for selected room not found");
  assert.match(await page.locator('[data-environmental-detail] h3').first().innerText(), /0.16/);
  await shot("09-room-ventilation", "[data-environmental-detail]");
  report.roomReports = true;
  await page.locator('[data-tab="foundation"]').click();
  const pile = await openStudio("pile");
  await pile.getByText("File", { exact: true }).first().waitFor();
  await shot("11-pile-plan", '[data-studio-pane="pile"]');
  report.studioLanguages.pile = "en";
  await page.close();
  await captureEnglishCad(
    browser,
    process.env.IFCX_VIEWER_URL || "http://127.0.0.1:5173/tests/package-harness.html",
    out,
    report,
  );
  assert.deepEqual(errors, []);
  await writeFile(`${out}/report.json`, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
} catch (e) {
  if (!page.isClosed()) await page.screenshot({ path: `${debug}/failure.png` });
  if (!page.isClosed())
    console.error(await page.locator("#message").innerText());
  throw e;
} finally {
  await browser.close();
}
