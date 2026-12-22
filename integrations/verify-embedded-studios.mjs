const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE || "playwright"
);
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
const root = fileURLToPath(new URL("../", import.meta.url));
import assert from "node:assert/strict";
const out =
  process.env.STUDIO_TEST_OUTPUT ||
  path.join(root, ".studio-dev/embedded-verification");
fs.mkdirSync(out, { recursive: true });
const url =
  process.env.IFCX_VIEWER_URL || process.argv[2] || "http://127.0.0.1:5180/";
const browser = await chromium.launch({
  executablePath: process.env.STUDIO_BROWSER || undefined,
  headless: true,
  args: ["--enable-unsafe-swiftshader", "--disable-gpu-sandbox"],
});
try {
  const page = await browser.newPage({
      locale: "nl-NL",
      viewport: { width: 1620, height: 1120 },
      acceptDownloads: true,
    }),
    errors = [],
    requests = [];
  page.on("pageerror", (e) => {
    errors.push(String(e));
    console.log("PAGE_ERROR", String(e));
  });
  page.on("request", (r) => requests.push(r.url()));
  await page.addInitScript(() => {
    window.addEventListener("message", (event) => {
      if (event.data?.protocol === "open-calc-studio/v1")
        window.__calcChannel = event.data.channel;
    });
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
  assert.equal(
    requests.some((u) => u.startsWith(new URL("studios/", url).href)),
    false,
    "Studios must remain lazy",
  );
  const schema = JSON.parse(
    fs.readFileSync(path.join(root, "crates/ifcx-reference/schemas/studios.json"), "utf8"),
  );
  await page.locator("#settings-open").click();
  assert.ok(await page.locator("#settings").isVisible());
  assert.ok((await page.locator("#settings").innerText()).includes("OpenAEC v" + schema.version));
  await page.locator("#settings-close").click();
  for (const [app, tab] of [
    ["calc", "cost"],
    ["planner", "planning"],
    ["pile", "foundation"],
  ]) {
    await page.locator('[data-tab="' + tab + '"]').click();
    await page.waitForFunction(
      (app) =>
        document.querySelector('[data-studio-pane="' + app + '"]')?.dataset
          .loaded === "true" ||
        document
          .querySelector('[data-studio-pane="' + app + '"] .embedded-status')
          ?.textContent?.startsWith("Openen mislukt"),
      app,
      { timeout: 180000 },
    );
    const pane = page.locator('[data-studio-pane="' + app + '"]'),
      status = await pane.locator(".embedded-status").textContent();
    console.log(app, status);
    fs.writeFileSync(out + "/" + app + "-host-status.txt", status);
    if (!(await pane.getAttribute("data-loaded"))) throw Error(status);
    const frame = await pane
      .locator("iframe")
      .elementHandle()
      .then((e) => e.contentFrame());
    await frame.evaluate(() => (window.__retained = "retained"));
    fs.writeFileSync(
      out + "/" + app + "-body.txt",
      await frame.locator("body").innerText(),
    );
    await pane.locator("[data-embedded-expand]").click();
    if (app === "calc") {
      await frame.locator('[data-row-index="0"] .col-description').dblclick();
      const input = frame.locator(".grid-cell-editor").first();
      await input.fill("IFCX DEMO CALC");
      await input.press("Enter");
      await frame
        .getByText("IFCX DEMO CALC", { exact: true })
        .first()
        .waitFor();
    } else if (app === "planner") {
      await frame
        .locator("[data-grid-data-cell]")
        .filter({ hasText: "first · Daken" })
        .first()
        .dblclick();
      const input = frame.locator("input:visible").first();
      await input.fill("IFCX DEMO PLANNER");
      await input.press("Enter");
      await frame
        .getByText("IFCX DEMO PLANNER", { exact: true })
        .first()
        .waitFor();
    } else {
      await frame
        .getByRole("button", { name: "Projectinformatie", exact: true })
        .click();
      await frame
        .locator("#project-name")
        .fill("IFCX DEMO PILE TEST DRAAGKRACHT");
      await frame
        .getByRole("dialog")
        .getByRole("button", { name: "Opslaan", exact: true })
        .click();
      await frame.locator("#project-name").waitFor({ state: "hidden" });
    }

    fs.writeFileSync(
      out + "/" + app + "-inputs.json",
      JSON.stringify(
        await frame
          .locator("input,textarea,[contenteditable],button")
          .evaluateAll((ns) =>
            ns.slice(0, 400).map((n) => ({
              tag: n.tagName,
              text: n.textContent?.slice(0, 60),
              value: n.value,
              type: n.type,
              aria: n.getAttribute("aria-label"),
              placeholder: n.getAttribute("placeholder"),
              testid: n.getAttribute("data-testid"),
            })),
          ),
        null,
        2,
      ),
    );
    await page.screenshot({ path: out + "/" + app + ".png" });
    await pane.locator("[data-embedded-expand]").click();
    const downloadPromise = page.waitForEvent("download");
    await pane.locator("[data-embedded-export]").click();
    const download = await downloadPromise;
    await download.saveAs(
      out + "/" + app + "-native" + (app === "planner" ? ".ifc" : ".json"),
    );
  }
  for (const [app, tab] of [
    ["calc", "cost"],
    ["planner", "planning"],
    ["pile", "foundation"],
  ]) {
    await page.locator('[data-tab="' + tab + '"]').click();
    const frame = await page
      .locator('iframe[data-studio="' + app + '"]')
      .elementHandle()
      .then((e) => e.contentFrame());
    assert.equal(await frame.evaluate(() => window.__retained), "retained");
    const marker =
      "IFCX DEMO " +
      (app === "calc" ? "CALC" : app === "planner" ? "PLANNER" : "PILE");
    assert.ok((await frame.locator("body").innerText()).includes(marker));
    const exportPromise = page.waitForEvent("download");
    await page
      .locator('[data-studio-pane="' + app + '"] [data-embedded-export]')
      .click();
    const download = await exportPromise;
    await download.saveAs(
      out + "/" + app + "-retained" + (app === "planner" ? ".ifc" : ".json"),
    );
    assert.ok(
      fs
        .readFileSync(
          out +
            "/" +
            app +
            "-retained" +
            (app === "planner" ? ".ifc" : ".json"),
          "utf8",
        )
        .includes(marker),
    );
  }

  const calc = JSON.parse(fs.readFileSync(out + "/calc-retained.json", "utf8")),
    costs = calc.items.filter((n) => n.rowType === "begrotingspost");
  assert.equal(costs.length, 2703);
  assert.equal(
    Math.round(costs.reduce((s, n) => s + n.total, 0) * 100),
    39744312,
  );
  assert.equal(new Set(costs.map((n) => n.id)).size, 2703);
  assert.ok(costs.every((n) => JSON.parse(n.notes).ifcx.elements.length === 1));
  const planning = fs.readFileSync(out + "/planner-retained.ifc", "utf8");
  assert.equal((planning.match(/IFCTASK\(/g) || []).length, 22);
  assert.equal((planning.match(/IFCRELSEQUENCE\(/g) || []).length, 5);
  assert.equal((planning.match(/\/elements\//g) || []).length, 2703);
  const pile = JSON.parse(fs.readFileSync(out + "/pile-retained.json", "utf8"));
  assert.equal(pile.inputs.load_points.length, 36);
  assert.equal(pile.inputs.cpts.length, 6);
  assert.equal(pile.inputs.bearing_capacities.length, 108);
  assert.equal(
    Object.keys(pile.user_state.pile_plans[0].selected_piles).length,
    36,
  );
  assert.ok(pile.metadata.description.includes("fictief"));
  assert.ok(
    Object.values(pile.user_state.pile_plans[0].selected_piles).every((p) =>
      p.external_references.some((r) => r.global_id.startsWith("/elements/")),
    ),
  );
  assert.equal(await page.locator("iframe.studio-frame").count(), 3);
  await page.locator('[data-tab="drawing"]').click();
  await page.waitForFunction(
    () =>
      document
        .querySelector(".cad-status")
        ?.textContent?.startsWith("IFCX geopend"),
    {},
    { timeout: 180000 },
  );
  assert.equal(await page.locator("iframe.cad-frame").count(), 1);
  await page.locator('[data-tab="foundation"]').click();
  await page.locator('[data-studio-view="reference"]').click();
  await page
    .locator(
      '#domain-content [data-select="/elements/0b6a8202a695544eb8c93fe7f34d805f"]',
    )
    .click();
  assert.equal(await page.locator("#studio-open").count(), 0);
  // Native user-imported branch-enabled budget: column indices must follow the rendered grid.
  const branchBudget = structuredClone(calc);
  branchBudget.schedule.branchesEnabled = true;
  branchBudget.schedule.activeBranchId = null;
  await page.evaluate(async (data) => {
    const frame = document.querySelector('iframe[data-studio="calc"]');
    await new Promise((resolve, reject) => {
      const id = 9001,
        timer = setTimeout(
          () => reject(Error("Native budget import timed out")),
          30000,
        );
      function reply(e) {
        if (
          e.source === frame.contentWindow &&
          e.data?.id === id &&
          e.data?.type === "reply"
        ) {
          clearTimeout(timer);
          window.removeEventListener("message", reply);
          e.data.error ? reject(Error(e.data.error)) : resolve(null);
        }
      }
      window.addEventListener("message", reply);
      frame.contentWindow.postMessage(
        {
          protocol: "open-calc-studio/v1",
          channel: window.__calcChannel,
          type: "import",
          id,
          payload: {
            data: new TextEncoder().encode(JSON.stringify(data)).buffer,
            fileName: "branches.ifcCalc",
          },
        },
        location.origin,
      );
    });
  }, branchBudget);
  const plannerFrame = await (
    await page.locator('iframe[data-studio="planner"]').elementHandle()
  ).contentFrame();
  await page.locator('[data-tab="planning"]').click();
  await plannerFrame.getByText("IFC", { exact: true }).first().click();
  // A model link must restore task workspace even when native IFC workspace was active.
  const costId = "/estimates/0b6a8202a695544eb8c93fe7f34d805f";
  const selectionFailures = [];
  for (const [relation, app] of [
    ["quantifies", "calc"],
    ["costs", "calc"],
    ["schedules", "planner"],
    ["pile", "pile"],
  ]) {
    await page
      .locator(`.connections [data-studio-relation="${relation}"]`)
      .click();
    await page.waitForFunction(
      (app) =>
        document
          .querySelector(`[data-studio-pane="${app}"] .embedded-status`)
          ?.textContent?.startsWith("Geselecteerd"),
      app,
      { timeout: 120000 },
    );
    const pane = page.locator(`[data-studio-pane="${app}"]`);
    const frame = await (
      await pane.locator("iframe").elementHandle()
    ).contentFrame();
    assert.equal(await frame.evaluate(() => window.__retained), "retained");
    await pane.locator("[data-embedded-expand]").click();
    if (app === "calc") {
      const row = calc.items.find((n) => n.id === costId);
      await frame.waitForFunction(
        (description) => {
          const active = document.querySelector(".grid-cell.active");
          const rect = active?.getBoundingClientRect();
          return (
            active
              ?.closest("[data-row-index]")
              ?.textContent.includes(description) &&
            rect.top >= 0 &&
            rect.bottom <= innerHeight
          );
        },
        row.description,
        { timeout: 20000 },
      );
      const description = await frame
        .locator(".grid-cell.active")
        .evaluate((e) => e.classList.contains("col-description"));
      if (description !== (relation === "costs"))
        selectionFailures.push(`${relation}: wrong active Calc column`);
    } else if (app === "planner") {
      await frame
        .waitForFunction(
          () =>
            document.querySelector(
              '[data-grid-row-key="/planning/work-8"][data-grid-active="true"]',
            ) ||
            document.querySelector(
              '[data-grid-row-key="/planning/work-8"][data-grid-selected="true"]',
            ),
          {},
          { timeout: 20000 },
        )
        .catch(() =>
          selectionFailures.push("Planner task workspace not revealed"),
        );
    } else {
      await frame.waitForFunction(
        () =>
          document
            .querySelector('[data-map-marker-key="load-point:10"]')
            ?.className.includes("selected"),
        {},
        { timeout: 20000 },
      );
    }
    fs.writeFileSync(
      out + `/${relation}-selection.txt`,
      await frame.locator("body").innerText(),
    );
    await page.screenshot({ path: out + `/${relation}-selection.png` });
    await pane.locator("[data-embedded-expand]").click();
  }
  assert.deepEqual(selectionFailures, []);
  await page.locator("#file").setInputFiles({
    name: "invalid.ifcx.zip",
    mimeType: "application/zip",
    buffer: Buffer.from("bad"),
  });
  await page.waitForFunction(() =>
    document
      .querySelector("#message")
      ?.textContent?.startsWith("Pakket niet geladen"),
  );
  assert.equal(await page.locator("iframe.studio-frame").count(), 3);
  await page
    .locator("#file")
    .setInputFiles(
      path.join(root, "crates/ifcx-reference/tests/fixtures/entrance.ifcx.zip"),
    );
  await page.waitForFunction(
    () =>
      document
        .querySelector("#message")
        ?.textContent?.includes("2 bouwdelen gecontroleerd"),
    {},
    { timeout: 120000 },
  );
  assert.equal(await page.locator("iframe.studio-frame").count(), 0);
  await page.locator('[data-tab="cost"]').click();
  await page.waitForFunction(
    () =>
      document.querySelector('[data-studio-pane="calc"]')?.dataset.loaded ===
      "true",
    {},
    { timeout: 120000 },
  );
  assert.ok(
    (
      await page
        .locator('[data-studio-pane="calc"] .embedded-status')
        .textContent()
    ).includes("2 posten"),
  );
  assert.deepEqual(
    requests.filter(
      (u) => !u.startsWith(new URL(url).origin) && !u.startsWith("blob:"),
    ),
    [],
  );
  fs.writeFileSync(
    out + "/probe.json",
    JSON.stringify(
      {
        url,
        errors,
        external: requests.filter(
          (u) => !u.startsWith(new URL(url).origin) && !u.startsWith("blob:"),
        ),
      },
      null,
      2,
    ),
  );
  assert.deepEqual(errors, []);
  console.log("THREE_NATIVE_EMBEDDED_STUDIOS_PASS");
} finally {
  await browser.close();
}
