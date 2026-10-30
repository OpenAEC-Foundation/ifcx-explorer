import assert from "node:assert/strict";
import fs from "node:fs";
const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE || "playwright"
);
const base = process.env.IFCX_VIEWER_URL || "http://127.0.0.1:5197/";
const output =
  process.env.STUDIO_TEST_OUTPUT || ".studio-dev/existing-piles-verification";
fs.mkdirSync(output, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.STUDIO_BROWSER,
  headless: true,
  args: ["--enable-unsafe-swiftshader"],
});
const report = {
  contextCount: 0,
  plannedCount: 0,
  modelSelection: false,
  unknownValues: false,
  nativeRoundtrip: false,
  themes: [],
  errors: [],
};
try {
  const context = await browser.newContext({
    locale: "nl-NL",
    viewport: { width: 1580, height: 1200 },
    acceptDownloads: true,
  });
  const page = await context.newPage();
  page.on("pageerror", (e) => {
    report.errors.push(String(e));
    console.log("PAGE_ERROR", String(e));
  });
  await page.addInitScript(() => {
    window.addEventListener("message", (e) => {
      const m = e.data;
      if (
        m?.protocol === "openaec-ifcx-embedded" &&
        m.type === "loaded" &&
        m.app === "pile"
      )
        window.__pileBridge = m;
    });
  });
  await page.goto(base + "?cad-preload=off");
  await page.waitForFunction(
    () =>
      document
        .querySelector("#message")
        ?.textContent?.includes("2848 bouwdelen gecontroleerd"),
    {},
    { timeout: 180000 },
  );
  await page.locator("#piles").check();
  await page.locator("#search").fill("Type 2 Bestaand");
  const object = page.locator("#objects .object").first();
  await object.waitFor();
  const id = await object.getAttribute("data-select");
  await object.click();
  await page.locator('#inspector [data-studio-relation="pile"]').click();
  await page
    .locator('[data-studio-pane="pile"][data-loaded="true"]')
    .waitFor({ timeout: 120000 });
  const frame = await (
    await page.locator('iframe[data-studio="pile"]').elementHandle()
  ).contentFrame();
  try {
    await frame
      .locator(`[data-existing-pile="${id}"][aria-pressed="true"]`)
      .waitFor({ timeout: 20000 });
  } catch (error) {
    console.log(
      "DIAGNOSTIC",
      JSON.stringify({
        markers: await frame.locator("[data-existing-pile]").count(),
        info: await frame
          .locator(".viewer-existing-pile-info")
          .allTextContents(),
        host: await page.locator(".embedded-status").allTextContents(),
        scripts: await frame
          .locator("script[src]")
          .evaluateAll((nodes) => nodes.map((n) => n.src)),
      }),
    );
    await page.screenshot({ path: output + "/failure.png" });
    throw error;
  }
  report.modelSelection = true;
  report.contextCount = await frame.locator("[data-existing-pile]").count();
  assert.equal(report.contextCount, 35);
  const info = frame.locator(".viewer-existing-pile-info");
  assert.match(await info.innerText(), /Bestaand/);
  assert.equal(
    await info
      .locator("dd")
      .allTextContents()
      .then((v) => v.filter((x) => x === "Onbekend").length),
    2,
  );
  report.unknownValues = true;
  for (const theme of ["light", "dark"]) {
    await page.locator("#settings-open").click();
    await page.locator("#theme").selectOption(theme);
    await page.locator("#settings-close").click();
    await page.locator('iframe[data-studio="pile"]').scrollIntoViewIfNeeded();
    await frame.waitForFunction(
      () =>
        document.querySelector(".viewer-canvas")?.getBoundingClientRect()
          .height > 200,
      {},
      { timeout: 10000 },
    );
    await frame
      .locator(".pile-plan-viewer")
      .screenshot({ path: output + "/existing-" + theme + ".png" });
    report.themes.push(theme);
  }
  await frame.locator('[data-map-marker-key^="load-point:"]').first().click();
  assert.equal(
    await frame.locator('[data-existing-pile][aria-pressed="true"]').count(),
    0,
  );
  report.plannedSelection = true;
  await page.locator('#inspector [data-studio-relation="pile"]').click();
  await frame
    .locator(`[data-existing-pile="${id}"][aria-pressed="true"]`)
    .waitFor();
  const downloadPromise = page.waitForEvent("download");
  await page
    .locator('[data-studio-pane="pile"] [data-embedded-export]')
    .click();
  const download = await downloadPromise;
  await download.saveAs(output + "/existing-roundtrip.ifcpp");
  const saved = JSON.parse(
    fs.readFileSync(output + "/existing-roundtrip.ifcpp", "utf8"),
  );
  report.plannedCount = saved.inputs.load_points.length;
  assert.equal(report.plannedCount, 36);
  assert.equal(
    Object.keys(saved.user_state.pile_plans[0].selected_piles).length,
    36,
  );
  const refs = saved.metadata.external_references.filter(
    (r) => r.entity === "IfcPile",
  );
  assert.equal(refs.length, 35);
  assert.equal(new Set(refs.map((r) => r.global_id)).size, 35);
  for (const ref of refs) {
    const p = JSON.parse(ref.description);
    assert.equal(p.status, "existing");
    assert.equal(p.design_load_kn, null);
    assert.equal(p.bearing_capacity_kn, null);
    assert.ok(
      !saved.inputs.load_points.some((l) => String(l.id) === ref.global_id),
    );
  }
  // Native read/write/read: initialize a second real embedded instance from its exported IFCPP.
  const token = crypto.randomUUID();
  const contents = JSON.stringify(saved);
  await page.evaluate(
    ({ token, contents }) => {
      const f = document.createElement("iframe");
      f.id = "pile-reopen-check";
      f.style = "width:1200px;height:800px";
      f.src =
        "/studios/pile/index.html#" +
        new URLSearchParams({ "ifcx-embed": token, origin: location.origin });
      document.body.append(f);
      const init = () =>
        f.contentWindow.postMessage(
          {
            protocol: "openaec-ifcx-embedded",
            version: 1,
            app: "pile",
            token,
            id: "reopen",
            type: "init",
            file: { name: "roundtrip.ifcpp", contents, warning: "" },
            theme: "light",
          },
          location.origin,
        );
      window.__reopenTimer = setInterval(init, 250);
      window.addEventListener("message", (e) => {
        if (
          e.source === f.contentWindow &&
          e.data?.token === token &&
          e.data.type === "loaded"
        ) {
          clearInterval(window.__reopenTimer);
          window.__reopened = true;
        }
      });
    },
    { token, contents },
  );
  await page.waitForFunction(
    () => window.__reopened === true,
    {},
    { timeout: 120000 },
  );
  const reopened = await (
    await page.locator("#pile-reopen-check").elementHandle()
  ).contentFrame();
  assert.equal(await reopened.locator("[data-existing-pile]").count(), 35);
  report.nativeRoundtrip = true;
  assert.deepEqual(report.errors, []);
  fs.writeFileSync(output + "/report.json", JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
} finally {
  await browser.close();
}
