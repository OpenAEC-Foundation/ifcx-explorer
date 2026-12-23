import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE || "playwright"
);
const base = process.env.IFCX_VIEWER_URL || "http://127.0.0.1:5173/tests/package-harness.html";
const out =
  process.env.STUDIO_TEST_OUTPUT || ".studio-dev/language-verification";
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.STUDIO_BROWSER || undefined,
  headless: true,
  args: ["--enable-unsafe-swiftshader"],
});
const report = {
  automatic: [],
  liveSwitch: false,
  preferencePersists: false,
  modelRetained: false,
  calcRetained: false,
  cadRetained: false,
  errors: [],
};
try {
  const context = await browser.newContext({
      locale: "en-GB",
      viewport: { width: 1480, height: 1000 },
    }),
    page = await context.newPage();
  async function choosePreference(id, value) {
    await page.locator("#settings-open").click();
    await page.locator("#settings").waitFor({ state: "visible" });
    await page.locator("#" + id).selectOption(value);
    await page.locator("#settings-close").click();
    await page.locator("#settings").waitFor({ state: "hidden" });
  }
  let packages = 0;
  page.on("pageerror", (e) => {
    report.errors.push(String(e));
    console.log("PAGE_ERROR", String(e));
  });
  page.on("requestfailed", (r) =>
    console.log("REQUEST_FAILED", r.url(), r.failure()?.errorText),
  );
  page.on("request", (r) => {
    if (new URL(r.url()).pathname === "/reference-school.ifcx.zip") packages++;
  });
  await page.goto(base, { waitUntil: "domcontentloaded", timeout: 120000 });
  await page.waitForFunction(() => document.documentElement.lang === "en");
  assert.equal(await page.locator("#language").inputValue(), "auto");
  assert.equal(await page.locator("#open").innerText(), "Open package");
  await page.waitForFunction(
    () =>
      document
        .querySelector("#message")
        ?.textContent?.includes("elements validated"),
    {},
    { timeout: 120000 },
  );
  assert.equal(
    await page.locator("#project-title").innerText(),
    "OpenAEC Reference School",
  );
  const canvas = await page.locator("#viewport canvas").elementHandle();
  assert.match(
    await page.locator('[data-domain="cost"] strong').innerText(),
    /397,443\.12/,
  );
  report.automatic.push({ browser: "en-GB", language: "en" });
  console.log("Automatic language and reference title verified");
  assert.deepEqual(await page.locator("#level option").allTextContents(), [
    "All storeys",
    "Ground floor",
    "First floor",
    "Roof level",
    "Upper roof",
  ]);
  const categories = await page.locator("#category option").allTextContents();
  assert.equal(categories.length, 10);
  assert.ok(categories.includes("Stairs and railings"));
  await page.locator("#category").selectOption("Fundering");
  await page.locator("#level").selectOption("/storeys/ground");
  const filteredCount = await page.locator("#object-count").innerText();
  await choosePreference("language", "nl");
  assert.equal(
    await page.locator("#category option:checked").innerText(),
    "Fundering",
  );
  assert.equal(
    await page.locator("#level option:checked").innerText(),
    "Begane grond",
  );
  await choosePreference("language", "en");
  assert.equal(await page.locator("#category").inputValue(), "Fundering");
  assert.equal(await page.locator("#level").inputValue(), "/storeys/ground");
  assert.equal(
    await page.locator("#category option:checked").innerText(),
    "Foundation",
  );
  assert.equal(
    await page.locator("#level option:checked").innerText(),
    "Ground floor",
  );
  assert.equal(await page.locator("#object-count").innerText(), filteredCount);
  report.filterLabels = true;
  await page.locator("#category").selectOption("");
  await page.locator("#level").selectOption("");

  await page.locator("#search").fill("IfcWall");
  await page.locator("#objects .object").first().click();
  const selected = await page
    .locator("#inspector code.path")
    .first()
    .innerText();
  const before = packages;
  await choosePreference("language", "nl");
  await page.waitForFunction(() => document.documentElement.lang === "nl");
  assert.equal(await page.locator("#open").innerText(), "Pakket openen");
  assert.equal(await page.locator("#search").inputValue(), "IfcWall");
  assert.equal(
    await page.locator("#project-title").innerText(),
    "OpenAEC Referentieschool",
  );
  assert.equal(
    await page.locator("#inspector code.path").first().innerText(),
    selected,
  );
  assert.ok(await canvas.evaluate((c) => c.isConnected));
  assert.equal(packages, before);
  report.modelRetained = true;
  report.liveSwitch = true;
  await page.reload();
  await page.waitForFunction(() => document.documentElement.lang === "nl");
  assert.equal(await page.locator("#language").inputValue(), "nl");
  assert.equal(await page.locator("#open").innerText(), "Pakket openen");
  report.preferencePersists = true;
  await choosePreference("theme", "blueprint");
  assert.equal(
    await page.locator("html").getAttribute("data-oa-theme"),
    "blueprint",
  );
  await page.locator("#settings-open").click();
  assert.equal(
    await page.locator("#settings-title").innerText(),
    "Instellingen",
  );
  const sizes = await page
    .locator(".setting-control select")
    .evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect().width));
  assert.equal(sizes[0], sizes[1]);
  await page.keyboard.press("Escape");
  assert.equal(await page.locator("#settings").isVisible(), false);
  assert.equal(
    await page
      .locator("#settings-open")
      .evaluate((n) => n === document.activeElement),
    true,
  );
  report.settingsPanel = true;
  console.log("Settings, theme and language persistence verified");
  await choosePreference("language", "auto");
  await page.waitForFunction(() => document.documentElement.lang === "en");
  await page.waitForFunction(
    () =>
      document
        .querySelector("#message")
        ?.textContent?.includes("elements validated"),
    {},
    { timeout: 120000 },
  );
  let releaseCalc, calcRequested;
  const calcGate = new Promise((r) => (releaseCalc = r)),
    calcStarted = new Promise((r) => (calcRequested = r));
  await page.route("**/studios/calc/index.html*", async (route) => {
    calcRequested();
    await calcGate;
    await route.continue();
  });
  await page.locator('#inspector [data-studio-relation="costs"]').click();
  await Promise.race([
    calcStarted,
    new Promise((_, reject) =>
      setTimeout(
        () => reject(new Error("Calc frame request did not start")),
        30000,
      ),
    ),
  ]);
  const calc = await page.locator('iframe[data-studio="calc"]').elementHandle();
  await choosePreference("language", "nl");
  await page.waitForFunction(() => document.documentElement.lang === "nl");
  releaseCalc();
  await page
    .locator('[data-studio-pane="calc"][data-loaded="true"]')
    .waitFor({ timeout: 150000 });
  await page.waitForFunction(
    () =>
      !!document
        .querySelector('[data-studio-pane="calc"]')
        ?.getAttribute("data-selection"),
    {},
    { timeout: 15000 },
  );
  report.pendingSelectionRetained = true;
  assert.ok(await calc.evaluate((f) => f.isConnected));
  assert.equal(await page.locator('iframe[data-studio="calc"]').count(), 1);
  report.calcRetained = true;
  console.log("Calc selection retained through language switch");
  await page.locator('[data-tab="drawing"]').click();
  await page.waitForFunction(
    () =>
      document
        .querySelector(".cad-status")
        ?.textContent?.includes("IFCX geopend"),
    {},
    { timeout: 240000 },
  );
  const cad = await page.locator("iframe.cad-frame").elementHandle();
  const sheet = await page.locator("#sheet").inputValue();
  const pages = packages;
  await choosePreference("language", "en");
  await page.waitForFunction(() =>
    document.querySelector(".cad-status")?.textContent?.includes("IFCX opened"),
  );
  assert.ok(await cad.evaluate((f) => f.isConnected));
  assert.equal(await page.locator("#sheet").inputValue(), sheet);
  assert.equal(await page.locator("iframe.cad-frame").count(), 1);
  assert.equal(packages, pages);
  assert.match(
    await page.locator("#sheet option:checked").innerText(),
    /Ground floor|First floor|Roof|Pile plan|Structural plans|Sections/,
  );
  assert.match(
    await page.locator("iframe.cad-frame").getAttribute("title"),
    /Ground floor|First floor|Roof|Pile plan|Structural plans|Sections/,
  );
  report.referenceTitles = true;
  report.cadRetained = true;
  console.log("CAD title translated and document retained");
  await page.locator("#settings-open").click();
  assert.equal(await page.locator("#settings-title").innerText(), "Settings");
  await page
    .locator("#settings")
    .screenshot({ path: path.join(out, "settings-en.png") });
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator("#settings-open").click();
  const panel = await page.locator("#settings").boundingBox();
  assert.ok(panel.x >= 0 && panel.x + panel.width <= 391);
  await page
    .locator("#settings")
    .screenshot({ path: path.join(out, "settings-mobile.png") });
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 1480, height: 1000 });
  await page
    .locator("header")
    .screenshot({ path: path.join(out, "header-en.png") });
  const header = await page.locator(".header-actions").boundingBox();
  assert.ok(header.x + header.width <= 1481, "Header controls must fit");
  await context.close();
  for (const [locale, expected] of [
    ["nl-BE", "nl"],
    ["fr-FR", "en"],
  ]) {
    const c = await browser.newContext({ locale });
    const p = await c.newPage();
    await p.goto(base, { waitUntil: "domcontentloaded", timeout: 120000 });
    await p.waitForFunction(
      (lang) => document.documentElement.lang === lang,
      expected,
    );
    assert.equal(await p.locator("#language").inputValue(), "auto");
    report.automatic.push({ browser: locale, language: expected });
    await c.close();
  }
  assert.deepEqual(report.errors, []);
  console.log(JSON.stringify(report, null, 2));
  fs.writeFileSync(
    path.join(out, "report.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
} finally {
  await browser.close();
}
