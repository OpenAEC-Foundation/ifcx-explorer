import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile, mkdir } from "node:fs/promises";
const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE || "playwright"
);
const out = ".studio-dev/pile-blueprint-review";
await mkdir(out, { recursive: true });
const facts = JSON.parse(await readFile(`${out}/core.json`, "utf8"));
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
const report = {
  ...facts,
  optionalVideoMaterial: true,
  errors: [],
  imports: 0,
};
page.on("pageerror", (e) => report.errors.push(e.message));
await page.addInitScript(() => {
  localStorage.setItem("openaec-ifcx-language", "en");
  localStorage.setItem("openaec-ifcx-theme", "light");
  window.pileImports = 0;
  window.addEventListener("message", (e) => {
    if (
      e.data?.protocol === "openaec-ifcx-embedded" &&
      e.data.app === "pile" &&
      e.data.type === "loaded"
    )
      window.pileImports++;
  });
});
try {
  await page.goto(
    (process.env.IFCX_VIEWER_URL || "http://127.0.0.1:5188/") +
      "?cad-preload=off",
  );
  await page
    .locator("#message")
    .filter({ hasText: /elements validated/ })
    .waitFor({ timeout: 150000 });
  await page.locator('[data-tab="foundation"]').click();
  const pane = page.locator('[data-studio-pane="pile"]');
  await page.waitForFunction(
    () =>
      document.querySelector('[data-studio-pane="pile"]')?.dataset.loaded ===
      "true",
    null,
    { timeout: 120000 },
  );
  const frame = await (
    await pane.locator("iframe").elementHandle()
  ).contentFrame();
  await frame.locator("header.titlebar-blueprint").waitFor();
  const assertLogo = async (selector) => {
    await frame.waitForFunction(
      (selector) => {
        const img = document.querySelector(selector);
        return (
          img instanceof HTMLImageElement &&
          img.complete &&
          img.naturalWidth > 0
        );
      },
      selector,
      { timeout: 10000 },
    );
    const src = new URL(
      await frame.locator(selector).getAttribute("src"),
      frame.url(),
    );
    assert.equal(src.pathname, "/studios/pile/pile-plan-studio-icon.png");
    const response = await page.request.get(src.href);
    assert.ok(response.ok());
    assert.equal(
      createHash("sha256")
        .update(await response.body())
        .digest("hex"),
      facts.approvedLogoSha256,
    );
  };
  await pane.locator(".studio-stage").scrollIntoViewIfNeeded();
  await assertLogo(".titlebar-icon img");
  await frame.getByRole("button", { name: "File", exact: true }).click();
  await frame.getByRole("button", { name: "About", exact: true }).click();
  await assertLogo(".bs-about-heading img");
  assert.ok(
    (await frame.locator(".bs-about-panel").innerText()).includes(
      facts.sourceVersion,
    ),
  );
  await frame.locator(".backstage-back").click();
  report.logoVerified = ["title bar", "About panel"];
  assert.equal(await frame.locator("html").getAttribute("lang"), "en");
  assert.equal(await frame.locator("[data-existing-pile-symbol]").count(), 35);
  assert.equal(await frame.locator(".viewer-existing-piles text").count(), 0);
  const info = frame.locator(".viewer-existing-pile-info");
  const optionsPanel = frame.locator(".right-panel-tabs");
  assert.equal(
    await optionsPanel.count(),
    0,
    "The embedded map starts with its properties panel closed",
  );
  const stage = pane.locator(".studio-stage");
  const canvas = frame.locator(".viewer-canvas");
  await stage.scrollIntoViewIfNeeded();
  const inline = async () => {
    assert.equal(
      await page
        .locator("#studio-panels")
        .evaluate((el) => el.classList.contains("studio-expanded")),
      false,
    );
    const [stageBox, mapBox, infoBox] = await Promise.all([
      stage.boundingBox(),
      canvas.boundingBox(),
      info.boundingBox(),
    ]);
    assert.ok(stageBox.height >= 760, "Expected the large lower Explorer pane");
    assert.ok(
      mapBox.height >= 400 && mapBox.width >= 500,
      "The inline map must retain usable space",
    );
    assert.ok(infoBox.height < 55, "Idle context row must stay compact");
    assert.ok(
      infoBox.y >= mapBox.y + mapBox.height - 1,
      "Context must sit below the map",
    );
    assert.ok(
      infoBox.y + infoBox.height <= stageBox.y + stageBox.height,
      "Context must fit inside the lower pane",
    );
    return {
      stageHeight: stageBox.height,
      mapHeight: mapBox.height,
      contextHeight: infoBox.height,
    };
  };
  report.inlinePanel = { desktop: await inline() };
  await page.setViewportSize({ width: 1440, height: 900 });
  await stage.scrollIntoViewIfNeeded();
  report.inlinePanel.narrowDesktop = await inline();
  await page.setViewportSize({ width: 1920, height: 1080 });
  await stage.scrollIntoViewIfNeeded();
  await canvas.hover();
  const hostScroll = () =>
    pane.evaluate((el) => {
      const positions = [];
      for (; el; el = el.parentElement) positions.push(el.scrollTop);
      return [window.scrollY, ...positions];
    });
  const inlineScroll = await hostScroll();
  const content = frame.locator(".viewer-content");
  const initialStyle = await content.getAttribute("style");
  await page.mouse.wheel(0, -100);
  await frame.waitForFunction(
    (style) =>
      document.querySelector(".viewer-content")?.getAttribute("style") !==
      style,
    initialStyle,
  );
  assert.deepEqual(
    await hostScroll(),
    inlineScroll,
    "Zooming the inline map must not scroll the Explorer",
  );
  const zoomedStyle = await content.getAttribute("style");
  await page.mouse.wheel(0, 100);
  await frame.waitForFunction(
    (style) =>
      document.querySelector(".viewer-content")?.getAttribute("style") !==
      style,
    zoomedStyle,
  );
  await pane.locator(".studio-panel-toolbar strong").hover();
  await frame.locator(".viewer-marker-tooltip").waitFor({ state: "hidden" });
  await pane.screenshot({ path: `${out}/11-pile-plan-inline.png` });
  await frame
    .getByRole("button", { name: "Pile options", exact: true })
    .click();
  await optionsPanel.waitFor();
  await frame.getByRole("tab", { name: "View", exact: true }).click();
  await frame.getByRole("button", { name: "Properties", exact: true }).click();
  await optionsPanel.waitFor({ state: "detached" });
  await frame
    .locator(`[data-existing-pile="${facts.existingModelId}"]`)
    .click();
  assert.equal(await frame.locator(".viewer-existing-piles text").count(), 1);
  assert.match(await info.innerText(), /Existing/);
  assert.equal(await info.getByText("Unknown", { exact: true }).count(), 2);
  assert.equal(
    await info.locator("details:not([open]) code").textContent(),
    facts.existingModelId,
  );
  await pane.locator("[data-embedded-expand]").click();
  await pane.screenshot({ path: `${out}/existing-context.png` });
  await pane.locator("[data-embedded-expand]").click();
  await page.locator("#piles").check();
  await page.locator("#search").fill(facts.plannedModelLabel);
  await page
    .locator(`#objects [data-select="${facts.plannedModelId}"]`)
    .click();
  await page.locator('#inspector [data-studio-relation="pile"]').click();
  await page.waitForFunction(() =>
    document
      .querySelector('[data-studio-pane="pile"]')
      ?.dataset.selection?.includes('"1"'),
  );
  assert.equal(await frame.locator(".viewer-existing-piles text").count(), 0);
  assert.ok(
    (await pane.locator("[data-studio-context]").innerText()).includes(
      facts.plannedModelLabel,
    ),
  );
  const settings = async (theme, language) => {
    await page.locator("#settings-open").click();
    if (theme) await page.locator("#theme").selectOption(theme);
    if (language) await page.locator("#language").selectOption(language);
    await page.locator("#settings-close").click();
  };
  await settings("dark", "nl");
  await frame.waitForFunction(
    () =>
      document.documentElement.lang === "nl" &&
      document.documentElement.dataset.oaTheme === "dark",
  );
  await pane.locator("[data-embedded-expand]").click();
  await pane.screenshot({ path: `${out}/dark.png` });
  await pane.locator("[data-embedded-expand]").click();
  await settings("light", "en");
  await frame.waitForFunction(
    () =>
      document.documentElement.lang === "en" &&
      document.documentElement.dataset.oaTheme === "light",
  );
  await pane.locator("[data-embedded-expand]").click();
  const parentBefore = await page.evaluate(() => scrollY);
  const before = await frame.locator(".viewer-content").getAttribute("style");
  await canvas.hover();
  await page.mouse.wheel(0, -100);
  await page.waitForTimeout(450);
  assert.equal(
    await page.evaluate(() => scrollY),
    parentBefore,
    "Native zoom must not scroll Explorer",
  );
  assert.notEqual(
    await frame.locator(".viewer-content").getAttribute("style"),
    before,
    "Native zoom must change",
  );
  await page.mouse.wheel(0, 100);
  await page.waitForTimeout(450);
  const downloadPromise = page.waitForEvent("download");
  await pane.locator("[data-embedded-export]").click();
  const download = await downloadPromise;
  await download.saveAs(`${out}/native.ifcpp`);
  const exported = JSON.parse(await readFile(`${out}/native.ifcpp`, "utf8"));
  assert.equal(exported.schema_version, 8);
  assert.equal(exported.inputs.load_points.length, 36);
  assert.equal(exported.inputs.cpts.length, 6);
  assert.equal(exported.inputs.bearing_capacities.length, 108);
  const refs = exported.metadata.external_references.filter(
    (r) => r.entity === "IfcPile",
  );
  assert.equal(refs.length, 35);
  for (const ref of refs) {
    const p = JSON.parse(ref.description);
    assert.equal(p.design_load_kn, null);
    assert.equal(p.bearing_capacity_kn, null);
  }
  const expected = "docs/media/video-reference-2026-11-06/11-pile-plan.png";
  await pane.screenshot({ path: `${out}/11-pile-plan.png` });
  report.screenshot = expected;
  report.imports = await page.evaluate(() => window.pileImports);
  assert.equal(report.imports, 1);
  assert.deepEqual(report.errors, []);
  report.hostThemeLanguageSwitches =
    "light/en â†’ dark/nl â†’ light/en; same native session";
  report.existingIdleLabels = 0;
  report.existingSelectedLabels = 1;
  report.wheelContainment = true;
  await writeFile(`${out}/browser.json`, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
} catch (e) {
  await page.screenshot({ path: `${out}/failure.png` });
  throw e;
} finally {
  await browser.close();
}
