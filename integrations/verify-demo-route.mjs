import {
  englishVideoPreferences,
  captureEnglishCad,
} from "./demo-cad-capture.mjs";
import assert from "node:assert/strict";
import { mkdir, writeFile, readFile } from "node:fs/promises";
const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE || "playwright"
);
const out = process.env.STUDIO_TEST_OUTPUT || ".studio-dev/demo-route";
await mkdir(out, { recursive: true });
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
  await shot("01-building", ".viewport-wrap");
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
  await shot("02-foundation-beam", ".viewport-wrap");
  await shot("04-beam-loads", ".structural-member");
  await page.locator("[data-report] [data-drawing-sheet]").click();
  await page.waitForFunction(
    () =>
      window.cadAcks.includes("opened") && window.cadAcks.includes("selected"),
    null,
    { timeout: 150000 },
  );
  assert.equal(await page.locator("#sheet").inputValue(), "/cad/d8");

  report.cadBeamAcknowledged = true;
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
    `${out}/calc-layout.json`,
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
  await shot("05-beam-cost", '[data-studio-pane="calc"]');
  // Desktop embedding must not turn into MobileWorkspace just because the
  // Explorer sidebars leave less than Calc's 760px phone breakpoint.
  const calcElement = await calc.frameElement();
  for (const width of ["700px", "100%", "600px"]) {
    await calcElement.evaluate((el, width) => {
      el.style.width = width;
    }, width);
    await calc.waitForFunction(
      () =>
        !!document.querySelector(".calc-studio-shell .cost-grid") &&
        !document.querySelector(".mobile-workspace"),
    );
    await calc.evaluate(
      () =>
        new Promise((r) =>
          requestAnimationFrame(() => requestAnimationFrame(r)),
        ),
    );
    assert.equal(await calc.locator(".mobile-workspace").count(), 0);
    assert.equal(await calc.locator(".cost-grid").count(), 1);
  }
  await calcElement.evaluate((el) => {
    el.style.width = "100%";
  });
  report.calcDesktopAtNarrowWidths = [700, 600];

  const downloadPromise = page.waitForEvent("download");
  await page
    .locator('[data-studio-pane="calc"] [data-embedded-export]')
    .click();
  const download = await downloadPromise;
  await download.saveAs(`${out}/calc-native.json`);
  const data = JSON.parse(await readFile(`${out}/calc-native.json`, "utf8")),
    rows = data.items.filter((n) => n.rowType === "begrotingspost");
  assert.equal(rows.length, 2703);
  const total = rows.reduce((sum, n) => sum + n.total, 0);
  assert.equal(Math.round(total * 100), 39744312);
  assert.ok(
    rows
      .find((n) => n.description === "Foundation beam 1")
      .notes.includes(beam),
  );
  report.calc = {
    rows: rows.length,
    total: Number(total.toFixed(2)),
    selected,
  };
  for (const theme of [
    "light",
    "dark",
    "blueprint",
    "high-contrast-dark",
    "high-contrast-light",
  ]) {
    await page.locator("#settings-open").click();
    await page.locator("#theme").selectOption(theme);
    await page.locator("#settings-close").click();
    await calc.locator(`[data-oa-theme="${theme}"]`).first().waitFor();
    assert.equal(await calc.evaluate(() => window.__retainedDemo), "retained");
    report.themes.push(theme);
  }
  await page.locator("#settings-open").click();
  await page.locator("#theme").selectOption("light");
  await page.locator("#settings-close").click();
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
  await shot("06-beam-planning", '[data-studio-pane="planner"]');
  report.plannerSelection = await page
    .locator('[data-studio-pane="planner"]')
    .getAttribute("data-selection");
  await page.locator('[data-tab="spaces"]').click();
  await page.locator(`#domain-content [data-select="${room}"]`).first().click();
  assert.match(await page.locator("#inspector h2").innerText(), /0.16/);
  await shot("07-room", ".viewport-wrap");
  await page.locator('[data-tab="checks"]').click();
  await page.locator('[data-calculation-view="daylight"]').click();
  await page
    .locator(
      '[data-environmental-report="/environmental/daylight/ground/0.16"]',
    )
    .click();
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
  if (await vent.count()) await vent.first().click();
  else throw Error("Ventilation report for selected room not found");
  await shot("09-room-ventilation", "[data-environmental-detail]");
  report.roomReports = true;
  const roomSelectionCount = await page.evaluate(
    () => window.cadAcks.filter((s) => s === "selected").length,
  );
  await page
    .locator("[data-environmental-detail] [data-drawing-sheet]")
    .first()
    .click();
  await page.waitForFunction(
    (before) => window.cadAcks.filter((s) => s === "selected").length > before,
    roomSelectionCount,
    { timeout: 120000 },
  );
  assert.equal(await page.locator("#sheet").inputValue(), "/cad/d1");

  report.cadRoomAcknowledged = true;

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
  if (!page.isClosed()) await page.screenshot({ path: `${out}/failure.png` });
  if (!page.isClosed())
    console.error(await page.locator("#message").innerText());
  throw e;
} finally {
  await browser.close();
}
