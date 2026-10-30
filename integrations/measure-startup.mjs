import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE || "playwright"
);
const base = process.env.IFCX_VIEWER_URL || "http://127.0.0.1:5198/";
const output =
  process.env.STUDIO_TEST_OUTPUT || ".studio-dev/startup-measurement";
fs.mkdirSync(output, { recursive: true });
const results = [];
const modes = process.env.STARTUP_CASES?.split(",") || [
  "legacy-model",
  "prepared-model",
  "legacy-model",
  "prepared-model",
  "legacy-cad",
  "prepared-cad",
];
function memory(pid) {
  const script = `$all=Get-CimInstance Win32_Process -Filter "Name = 'msedge.exe'"; $ids=[System.Collections.Generic.HashSet[int]]::new(); [void]$ids.Add(${pid}); do {$changed=$false; foreach($p in $all){if($ids.Contains([int]$p.ParentProcessId)){if($ids.Add([int]$p.ProcessId)){$changed=$true}}}}while($changed); $owned=@($all|Where-Object {$ids.Contains([int]$_.ProcessId)}); [pscustomobject]@{processes=$owned.Count;workingSetBytes=($owned|Measure-Object WorkingSetSize -Sum).Sum;privateBytes=($owned|Measure-Object PrivatePageCount -Sum).Sum}|ConvertTo-Json -Compress`;
  return JSON.parse(
    execFileSync("powershell.exe", ["-NoProfile", "-Command", script], {
      encoding: "utf8",
      windowsHide: true,
    }),
  );
}
for (const mode of modes) {
  const server = await chromium.launchServer({
    executablePath: process.env.STUDIO_BROWSER,
    headless: true,
    args: ["--enable-unsafe-swiftshader"],
  });
  const browser = await chromium.connect(server.wsEndpoint());
  const record = {
    mode,
    browser: browser.version(),
    marks: {},
    memory: [],
    drawings: [],
    errors: [],
  };
  try {
    const context = await browser.newContext({
      locale: "nl-NL",
      viewport: { width: 1480, height: 1000 },
    });
    const page = await context.newPage();
    page.on("pageerror", (e) => {
      record.errors.push(String(e));
      console.log("PAGE_ERROR", String(e));
    });
    page.on("console", (m) => {
      if (m.text().includes("CAD background"))
        console.log("BACKGROUND_ERROR", m.text());
    });
    const requests = [];
    page.on("request", (r) => requests.push(new URL(r.url()).pathname));
    const legacy = mode.startsWith("legacy"),
      cad = mode.endsWith("cad");
    const url =
      base +
      "?" +
      new URLSearchParams({
        startup: legacy ? "legacy" : "prepared",
        "cad-preload": !legacy && cad ? "on" : "off",
      });
    console.log("START", mode);
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 120000 });
    await page.waitForFunction(
      () => performance.getEntriesByName("ifcx:model-painted").length > 0,
      {},
      { timeout: 180000 },
    );
    record.modelMs = await page.evaluate(
      () => performance.getEntriesByName("ifcx:model-painted")[0].startTime,
    );
    assert.match(
      await page.locator("#message").innerText(),
      /2848 bouwdelen gecontroleerd/,
    );
    const sample = async (stage) => {
      const cdp = await context.newCDPSession(page);
      const heap = await cdp.send("Runtime.getHeapUsage");
      await cdp.detach();
      record.memory.push({
        stage,
        ...memory(server.process().pid),
        jsHeapBytes: heap.usedSize,
      });
    };
    await sample("model");
    console.log(
      "MODEL",
      mode,
      Math.round(record.modelMs),
      record.memory.at(-1),
    );
    if (!legacy) {
      assert.ok(!requests.includes("/reference-school.ifcx.zip"));
      assert.ok(!requests.some((p) => /ifcx_wasm.*wasm$/.test(p)));
    }
    if (cad) {
      if (!legacy) {
        let last = "";
        const progress = setInterval(async () => {
          const state = await page
            .locator("#cad-panel")
            .getAttribute("data-preloaded")
            .catch(() => null);
          if (state !== last) {
            last = state;
            console.log("PRELOAD_PROGRESS", state);
          }
        }, 2000);
        try {
          await page.waitForFunction(
            () =>
              document
                .querySelector("#cad-panel")
                ?.getAttribute("data-preloaded") === "6" &&
              document
                .querySelector("#cad-panel")
                ?.getAttribute("data-preload-state") === "ready",
            {},
            { timeout: 360000 },
          );
        } finally {
          clearInterval(progress);
        }
        assert.equal(
          await page.locator("#cad-panel").getAttribute("data-preload-state"),
          "ready",
        );
        await sample("preloaded-six");
        console.log("ALL_PRELOADED", record.memory.at(-1));
      }
      await page.locator('[data-tab="drawing"]').click();
      const sheets = [
        "/cad/d1",
        "/cad/d2",
        "/cad/d3",
        "/cad/d7",
        "/cad/d8",
        "/cad/d9",
      ];
      for (const sheet of sheets) {
        const start = performance.now();
        await page.locator("#sheet").selectOption(sheet);
        await page.waitForFunction(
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
        record.drawings.push({
          sheet,
          switchMs: Math.round(performance.now() - start),
        });
        console.log("DRAWING", mode, record.drawings.at(-1));
      }
      await sample("opened-six");
      const start = performance.now();
      await page.locator("#sheet").selectOption("/cad/d1");
      await page.waitForFunction(
        () =>
          document
            .querySelector("iframe.cad-frame")
            ?.getAttribute("data-drawing") === "/cad/d1" &&
          document
            .querySelector(".cad-status")
            ?.textContent?.includes("IFCX geopend"),
      );
      record.cachedSwitchMs = Math.round(performance.now() - start);
      assert.equal(await page.locator("iframe.cad-frame").count(), 1);
    }
    record.marks = await page.evaluate(() =>
      Object.fromEntries(
        performance
          .getEntriesByType("mark")
          .filter((e) => e.name.startsWith("ifcx:"))
          .map((e) => [e.name, e.startTime]),
      ),
    );
    record.downloadedPaths = requests;
    assert.deepEqual(record.errors, []);
    results.push(record);
    fs.writeFileSync(
      path.join(output, "results.json"),
      JSON.stringify(
        {
          date: new Date().toISOString(),
          base,
          method:
            "Fresh Edge process/context per run; localhost production build; SwiftShader; total process private/working-set bytes include descendants, JS heap excludes WASM/GPU; no forced GC.",
          results,
        },
        null,
        2,
      ),
    );
  } catch (error) {
    await pageScreenshot(browser, path.join(output, mode + "-failure.png"));
    throw error;
  } finally {
    await browser.close();
    await server.close();
  }
}
async function pageScreenshot(browser, name) {
  const page = browser.contexts()[0]?.pages()[0];
  if (page) await page.screenshot({ path: name }).catch(() => {});
}
console.log("MEASUREMENTS_WRITTEN", path.join(output, "results.json"));
