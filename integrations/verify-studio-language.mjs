import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE || "playwright"
);
const out = process.env.STUDIO_TEST_OUTPUT || ".studio-dev/studio-language";
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.STUDIO_BROWSER,
  headless: true,
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({
  viewport: { width: 1920, height: 1080 },
  locale: "nl-NL",
  acceptDownloads: true,
});
const report = { browser: "nl-NL", initialHost: "en", apps: {}, errors: [] };
page.on("pageerror", (e) => report.errors.push(e.message));
await page.addInitScript(() => {
  localStorage.setItem("openaec-ifcx-language", "en");
  localStorage.setItem("openaec-ifcx-theme", "light");
  localStorage.setItem("ops-locale", "nl");
  window.__studioLoads = {};
  window.addEventListener("message", (e) => {
    if (
      e.data?.protocol === "openaec-ifcx-embedded" &&
      e.data.type === "loaded"
    )
      window.__studioLoads[e.data.app] =
        (window.__studioLoads[e.data.app] || 0) + 1;
  });
});
const setLanguage = async (language) => {
  const expanded = page.locator("#studio-panels.studio-expanded [data-studio-pane]:visible [data-embedded-expand]");
  const toggle = (await expanded.count()) ? await expanded.elementHandle() : undefined;
  if (toggle) await toggle.click();
  await page.locator("#settings-open").click();
  await page.locator("#language").selectOption(language);
  await page.locator("#settings-close").click();
  if (toggle) await toggle.click();
};
const waitLanguage = (frame, language) =>
  frame.waitForFunction(
    (language) => document.documentElement.lang === language,
    language,
    { timeout: 30000 },
  );
const exportFile = async (pane) => {
  const pending = page.waitForEvent("download");
  await pane.locator("[data-embedded-export]").click();
  const download = await pending;
  return readFile(await download.path(), "utf8");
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
  const sessions = [];
  for (const [app, tab] of [
    ["planner", "planning"],
    ["pile", "foundation"],
  ]) {
    await page.locator(`[data-tab="${tab}"]`).click();
    const pane = page.locator(`[data-studio-pane="${app}"]`);
    await page.waitForFunction(
      (app) =>
        document.querySelector(`[data-studio-pane="${app}"]`)?.dataset
          .loaded === "true",
      app,
      { timeout: 150000 },
    );
    const handle = await pane.locator("iframe").elementHandle(),
      frame = await handle.contentFrame();
    await waitLanguage(frame, "en");
    assert.match(await frame.locator("body").innerText(), /\bFile\b/);
    await frame.evaluate(() => {
      window.__languageSessionMarker = "retained";
    });
    await pane.locator("[data-embedded-expand]").click();
    const marker = `IFCX LANGUAGE RETAINED ${app.toUpperCase()}`;
    if (app === "planner") {
      await frame
        .locator("[data-grid-data-cell]")
        .filter({ hasText: "First floor · Roofs" })
        .first()
        .dblclick();
      const input = frame.locator("input:visible").first();
      await input.fill(marker);
      await input.press("Enter");
      await frame.getByText(marker, { exact: true }).first().waitFor();
    } else {
      await frame
        .getByRole("button", { name: "Project information", exact: true })
        .click();
      await frame.locator("#project-name").fill(marker);
      await frame
        .getByRole("dialog")
        .getByRole("button", { name: "Save", exact: true })
        .click();
      await frame.locator("#project-name").waitFor({ state: "hidden" });
      await frame
        .getByRole("button", { name: "Preferences", exact: true })
        .click();
      const languageRow = frame
        .getByRole("dialog")
        .locator(".settings-row")
        .filter({ hasText: "IFCX Explorer" });
      assert.equal(await languageRow.locator("button").isDisabled(), true);
      await setLanguage("nl");
      await waitLanguage(frame, "nl");
      await frame
        .getByRole("dialog")
        .getByRole("button", { name: "Annuleren", exact: true })
        .click();
      await waitLanguage(frame, "nl");
      await setLanguage("en");
      await waitLanguage(frame, "en");
      await frame
        .getByRole("button", { name: "Preferences", exact: true })
        .click();
      await frame
        .getByRole("dialog")
        .getByRole("button", { name: "Save", exact: true })
        .click();
      await waitLanguage(frame, "en");
      report.pileSettingsPreserveHostLanguage = true;
    }
    const before = await exportFile(pane);
    assert(before.includes(marker));
    await pane.locator("[data-embedded-expand]").click();
    for (const language of ["nl", "en"]) {
      await setLanguage(language);
      await waitLanguage(frame, language);
    }
    assert(await handle.evaluate((f) => f.isConnected));
    assert.equal(
      await frame.evaluate(() => window.__languageSessionMarker),
      "retained",
    );
    const after = await exportFile(pane);
    assert(after.includes(marker));
    if (app === "planner") {
      assert.deepEqual(
        after.match(/^#.*=IFCTASK\(.*$/gm),
        before.match(/^#.*=IFCTASK\(.*$/gm),
      );
      assert.equal((after.match(/IFCTASK\(/g) || []).length, 22);
    } else {
      const a = JSON.parse(after),
        b = JSON.parse(before);
      assert.equal(a.metadata.name, marker);
      assert.deepEqual(a.inputs, b.inputs);
      assert.deepEqual(a.user_state, b.user_state);
      assert.equal(a.inputs.load_points.length, 36);
      assert.equal(a.inputs.bearing_capacities.length, 108);
    }
    await writeFile(
      `${out}/${app}-body-en.txt`,
      await frame.locator("body").innerText(),
    );
    await pane.screenshot({ path: `${out}/${app}-en.png` });
    sessions.push({ app, tab, pane, handle, frame, marker });
    report.apps[app] = {
      initialEnglish: true,
      liveSwitch: true,
      editedExportPreserved: true,
    };
  }
  // A hidden pane receives updates too, without replacement or a second import.
  await page.locator('[data-tab="model"]').click();
  await setLanguage("nl");
  for (const s of sessions) await waitLanguage(s.frame, "nl");
  await setLanguage("en");
  for (const s of sessions) await waitLanguage(s.frame, "en");
  for (const s of sessions) {
    assert(await s.handle.evaluate((f) => f.isConnected));
    assert.equal(
      await s.frame.evaluate(() => window.__languageSessionMarker),
      "retained",
    );
    assert.equal(
      await page.locator(`[data-studio-pane="${s.app}"] iframe`).count(),
      1,
    );
    report.apps[s.app].hiddenSwitch = true;
  }
  assert.equal(
    await page.evaluate(() => localStorage.getItem("ops-locale")),
    "nl",
  );
  report.standalonePlannerPreferencePreserved = true;
  report.loads = await page.evaluate(() => window.__studioLoads);
  assert.deepEqual(report.errors, []);
  console.log(JSON.stringify(report));
} finally {
  await writeFile(`${out}/report.json`, JSON.stringify(report, null, 2));
  await browser.close();
}
