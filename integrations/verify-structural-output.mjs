const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE || "playwright"
);
import { mkdir, writeFile } from "node:fs/promises";
const out = process.env.STUDIO_TEST_OUTPUT || ".studio-dev/structural-browser";
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.STUDIO_BROWSER,
  headless: true,
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 1100 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.addInitScript(() => {
  localStorage.setItem("openaec-ifcx-language", "nl");
  localStorage.setItem("openaec-ifcx-theme", "light");
});
try {
  const url = new URL(process.env.IFCX_VIEWER_URL || "http://127.0.0.1:5173/");
  url.searchParams.set("cad-preload", "off");
  await page.goto(url.href);
  await page
    .locator("#message")
    .filter({ hasText: /gecontroleerd/ })
    .waitFor({ timeout: 120000 });
  if (await page.locator('[data-tab="analysis"]').count())
    throw new Error("Duplicate analysis tab remains");
  await page.locator('[data-tab="checks"]').click();
  await page
    .locator(
      '#domain-content button[data-select="/elements/af985e46c47254ef82e212d9aaf52181"]',
    )
    .click();
  await page.locator("[data-report]").waitFor();
  await page
    .locator("[data-report]")
    .screenshot({ path: out + "/report-nl.png" });
  const nl = await page.locator("[data-report]").innerText();
  if (!nl.includes("129,5") || !nl.includes("58 mm²") || !nl.includes("9.010"))
    throw new Error("Missing source values");
  const pile = "/elements/92d7994dc7f654e4b2b392fedd3d30e6";
  await page.locator(`.structural-actions [data-select="${pile}"]`).click();
  if (
    !(await page
      .locator("#inspector")
      .innerText()
      .then((v) => v.includes(pile)))
  )
    throw new Error("Pile identity lost");
  if (
    !(await page
      .locator(
        `.structural-actions [data-select="${pile}"][aria-current="true"]`,
      )
      .count())
  )
    throw new Error("Report pile not marked");
  await page.locator("[data-report] [data-drawing-sheet]").click();
  await page
    .locator(".cad-status")
    .filter({ hasText: /IFCX geopend/ })
    .waitFor({ timeout: 150000 });
  if ((await page.locator("#sheet").inputValue()) !== "/cad/d8")
    throw new Error("Wrong drawing");
  if (
    !(await page
      .locator("#inspector")
      .innerText()
      .then((v) => v.includes(pile)))
  )
    throw new Error("Drawing changed pile");
  await page.locator('[data-tab="checks"]').click();
  await page.locator("#settings-open").click();
  await page.locator("#theme").selectOption("dark");
  await page.locator("#settings-close").click();
  await page
    .locator("[data-report]")
    .screenshot({ path: out + "/report-dark.png" });
  await page.locator("#settings-open").click();
  const settings = await page
    .locator("select")
    .evaluateAll((xs) =>
      xs.map((x) => ({ id: x.id, values: [...x.options].map((o) => o.value) })),
    );
  const language = settings.find(
    (s) => s.values.includes("auto") && s.values.includes("en"),
  );
  if (!language) throw new Error("Language setting missing");
  await page.locator("#" + language.id).selectOption("en");
  await page.locator("#settings-close").click();
  const en = await page.locator("[data-report]").innerText();
  if (!en.includes("Source output") || !en.includes("Foundation"))
    throw new Error("English report missing");
  await page
    .locator("[data-report]")
    .screenshot({ path: out + "/report-en.png" });
  if (errors.length) throw new Error(errors.join("\n"));
  const report = {
    sourceValues: true,
    pileSelection: true,
    drawing: "CP-21",
    nativeCadOpened: true,
    pilePreservedInDrawing: true,
    singleCalculationsTab: true,
    languages: ["nl", "en"],
    themes: ["light", "dark"],
    errors,
  };
  await writeFile(out + "/report.json", JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
} catch (e) {
  await page.screenshot({ path: out + "/failure.png" });
  console.error(e);
  console.error(
    "MESSAGE",
    await page
      .locator("#message")
      .innerText()
      .catch(() => ""),
  );
  process.exitCode = 1;
} finally {
  await browser.close();
}
