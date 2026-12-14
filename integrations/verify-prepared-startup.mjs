import assert from "node:assert/strict";
import fs from "node:fs";
const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE || "playwright"
);
const base = process.env.IFCX_VIEWER_URL || "http://127.0.0.1:5198/";
const output =
  process.env.STUDIO_TEST_OUTPUT || ".studio-dev/prepared-verification";
fs.mkdirSync(output, { recursive: true });
const manifest = await (await fetch(base + "reference-startup.json")).json();
const browser = await chromium.launch({
  executablePath: process.env.STUDIO_BROWSER,
  headless: true,
  args: ["--enable-unsafe-swiftshader"],
});
const report = {
  modelFallback: false,
  lazyDrawingStartup: false,
  lazySourceFallback: false,
  foregroundPriority: false,
  pauseWhileVisible: false,
  resume: false,
  packageReplacement: false,
  errors: [],
};
async function make() {
  const context = await browser.newContext({
    locale: "nl-NL",
    viewport: { width: 1480, height: 1000 },
  });
  const page = await context.newPage();
  page.on("pageerror", (e) => report.errors.push(String(e)));
  return { context, page };
}
const ready = (page) =>
  page.waitForFunction(
    () => performance.getEntriesByName("ifcx:model-painted").length > 0,
    {},
    { timeout: 180000 },
  );
const drawing = (page, sheet) =>
  page.waitForFunction(
    (s) =>
      document
        .querySelector("iframe.cad-frame")
        ?.getAttribute("data-drawing") === s &&
      document
        .querySelector(".cad-status")
        ?.textContent?.includes("IFCX geopend"),
    sheet,
    { timeout: 240000 },
  );
try {
  {
    const { context, page } = await make();
    let zips = 0;
    page.on("request", (r) => {
      if (new URL(r.url()).pathname === "/reference-school.ifcx.zip") zips++;
    });
    await page.route("**" + manifest.projection.path, (r) =>
      r.fulfill({ body: "corrupt", contentType: "application/octet-stream" }),
    );
    await page.goto(base + "?cad-preload=off");
    await ready(page);
    assert.equal(zips, 1);
    assert.ok(
      await page.evaluate(
        () => performance.getEntriesByName("ifcx:prepared-fallback").length,
      ),
    );
    report.modelFallback = true;
    await context.close();
    console.log("MODEL_FALLBACK_OK");
  }
  {
    const { context, page } = await make();
    let zips = 0;
    const drawingRequests = [];
    const drawingPaths = new Set(
      Object.values(manifest.drawings).map(({ path }) => path),
    );
    page.on("request", (r) => {
      const { pathname } = new URL(r.url());
      if (pathname === "/reference-school.ifcx.zip") zips++;
      if (drawingPaths.has(pathname)) drawingRequests.push(pathname);
    });
    await page.route("**" + manifest.drawings["/cad/d1"].path, (r) =>
      r.fulfill({ body: "corrupt", contentType: "application/octet-stream" }),
    );
    await page.goto(base);
    await ready(page);
    // Cover the former 3-second deadline for background drawing preparation.
    await page.waitForTimeout(3300);
    assert.equal(zips, 0);
    assert.deepEqual(drawingRequests, []);
    assert.equal(await page.locator("iframe.cad-frame").count(), 0);
    report.lazyDrawingStartup = true;
    await page.locator('[data-tab="drawing"]').click();
    await page.locator("#sheet").selectOption("/cad/d1");
    await drawing(page, "/cad/d1");
    assert.equal(
      drawingRequests.filter(
        (path) => path === manifest.drawings["/cad/d1"].path,
      ).length,
      1,
    );
    assert.equal(zips, 1);
    assert.equal(await page.locator("iframe.cad-frame").count(), 1);
    report.lazySourceFallback = true;
    await context.close();
    console.log("LAZY_SOURCE_FALLBACK_OK");
  }
  {
    const { context, page } = await make();
    let release, requested;
    const gate = new Promise((r) => (release = r)),
      started = new Promise((r) => (requested = r));
    await page.route("**" + manifest.drawings["/cad/d1"].path, async (r) => {
      requested();
      await gate;
      await r.continue();
    });
    await page.goto(base + "?cad-preload=on");
    await ready(page);
    await Promise.race([
      started,
      new Promise((_, reject) =>
        setTimeout(
          () => reject(Error("Background request did not start")),
          30000,
        ),
      ),
    ]);
    await page.locator('[data-tab="drawing"]').click();
    await page.locator("#sheet").selectOption("/cad/d7");
    release();
    await drawing(page, "/cad/d7");
    report.foregroundPriority = true;
    const count = await page
      .locator("#cad-panel")
      .getAttribute("data-preloaded");
    await page.waitForTimeout(1000);
    assert.equal(
      await page.locator("#cad-panel").getAttribute("data-preloaded"),
      count,
    );
    assert.equal(
      await page.locator("iframe.cad-frame").getAttribute("data-drawing"),
      "/cad/d7",
    );
    report.pauseWhileVisible = true;
    await page.locator('[data-tab="model"]').click();
    await page.waitForFunction(
      (n) =>
        Number(
          document.querySelector("#cad-panel")?.getAttribute("data-preloaded"),
        ) > Number(n),
      count,
      { timeout: 120000 },
    );
    report.resume = true;
    await page
      .locator("#file")
      .setInputFiles("examples/reference-school.ifcx.zip");
    await page.waitForFunction(
      () =>
        document
          .querySelector("#message")
          ?.textContent?.startsWith("reference-school.ifcx.zip ·") &&
        document
          .querySelector("#message")
          ?.textContent?.includes("2848 bouwdelen gecontroleerd"),
      {},
      { timeout: 180000 },
    );
    assert.equal(await page.locator("iframe.cad-frame").count(), 0);
    assert.equal(
      await page.locator("#cad-panel").getAttribute("data-preload-total"),
      "0",
    );
    report.packageReplacement = true;
    await context.close();
    console.log("PRIORITY_PAUSE_REPLACEMENT_OK");
  }
  assert.deepEqual(report.errors, []);
  fs.writeFileSync(output + "/report.json", JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
} finally {
  await browser.close();
}
