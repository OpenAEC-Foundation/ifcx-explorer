import assert from "node:assert/strict";
import fs from "node:fs";
const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE || "playwright"
);
const url = process.env.IFCX_VIEWER_URL || "http://127.0.0.1:5197/";
const output = process.env.STUDIO_TEST_OUTPUT;
if (output) fs.mkdirSync(output, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.STUDIO_BROWSER || undefined,
  headless: true,
  args: ["--enable-unsafe-swiftshader", "--disable-gpu-sandbox"],
});
const results = {
  url,
  labels: [],
  wheel: [],
  pageErrors: [],
  passiveErrors: [],
};
try {
  const page = await browser.newPage({
    viewport: { width: 1480, height: 1050 },
    acceptDownloads: true,
  });
  page.on("pageerror", (e) => results.pageErrors.push(String(e)));
  page.on("console", (m) => {
    if (/passive.*listener|Unable to preventDefault/i.test(m.text()))
      results.passiveErrors.push(m.text());
  });
  await page.goto(url);
  await page.waitForFunction(
    () =>
      document
        .querySelector("#message")
        ?.textContent?.includes("2848 bouwdelen gecontroleerd"),
    {},
    { timeout: 180000 },
  );
  await page.locator('[data-tab="foundation"]').click();
  const pane = page.locator('[data-studio-pane="pile"][data-loaded="true"]');
  await pane.waitFor({ timeout: 120000 });
  const frame = await (
    await pane.locator("iframe").elementHandle()
  ).contentFrame();
  await frame.locator(".viewer-cpt-label").first().waitFor();
  results.labels = await frame.locator(".viewer-cpt-label").allTextContents();
  await frame.evaluate(() => {
    window.__ifcxWheels = [];
    document
      .querySelector(".viewer-canvas")
      .addEventListener(
        "wheel",
        (event) =>
          setTimeout(
            () =>
              window.__ifcxWheels.push({
                trusted: event.isTrusted,
                cancelable: event.cancelable,
                prevented: event.defaultPrevented,
              }),
            0,
          ),
        { passive: true },
      );
  });
  for (const expanded of [false, true, false]) {
    if (expanded || results.wheel.length === 2)
      await pane.locator("[data-embedded-expand]").click();
    if (!expanded) await pane.scrollIntoViewIfNeeded();
    const canvas = frame.locator(".viewer-canvas");
    const rect = await canvas.boundingBox();
    assert.ok(rect);
    const x = rect.x + rect.width * 0.4,
      y = Math.min(rect.y + rect.height * 0.4, 950);
    assert.ok(y > rect.y && y < rect.y + rect.height);
    await page.mouse.move(x, y);
    const before = {
      parent: await page.evaluate(() => scrollY),
      frame: await frame.evaluate(() => scrollY),
      transform: await frame.locator(".viewer-content").getAttribute("style"),
    };
    await page.mouse.wheel(0, -180);
    await frame.waitForFunction(
      (style) =>
        document.querySelector(".viewer-content").getAttribute("style") !==
        style,
      before.transform,
    );
    // Native zoom state commits after120ms; also allow the browser default scroll to settle.
    await page.waitForTimeout(250);
    results.wheel.push({
      expanded,
      before,
      after: {
        parent: await page.evaluate(() => scrollY),
        frame: await frame.evaluate(() => scrollY),
        transform: await frame.locator(".viewer-content").getAttribute("style"),
      },
      event: await frame.evaluate(() => window.__ifcxWheels.at(-1)),
    });
  }
  // Wheel outside the native map should retain normal host-page scrolling.
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.mouse.move(15, 100);
  await page.mouse.wheel(0, 250);
  await page.waitForTimeout(250);
  results.hostScrollOutside = await page.evaluate(() => scrollY);
  if (output) {
    await page.screenshot({ path: output + "/pile-interaction.png" });
    fs.writeFileSync(
      output + "/results.json",
      JSON.stringify(results, null, 2),
    );
  }
  console.log(JSON.stringify(results, null, 2));
  assert.deepEqual([...results.labels].sort(), ["1", "2", "3", "4", "5", "6"]);
  for (const step of results.wheel) {
    assert.notEqual(step.before.transform, step.after.transform);
    assert.equal(
      step.after.parent,
      step.before.parent,
      "Wheel zoom must not scroll host",
    );
    assert.equal(
      step.after.frame,
      step.before.frame,
      "Wheel zoom must not scroll native document",
    );
    assert.equal(step.event.trusted, true);
    assert.equal(step.event.prevented, true);
    const before = Number(step.before.transform.match(/scale\(([^)]+)\)/)[1]),
      after = Number(step.after.transform.match(/scale\(([^)]+)\)/)[1]);
    assert.ok(
      Math.abs(after / before - 1.12) < 0.02,
      "One zoom step per wheel input",
    );
  }
  assert.ok(
    results.hostScrollOutside > 0,
    "Host wheel scroll outside the map should remain usable",
  );
  assert.deepEqual(results.pageErrors, []);
  assert.deepEqual(results.passiveErrors, []);
  console.log("PILE_LABELS_AND_WHEEL_PASS");
} finally {
  await browser.close();
}
