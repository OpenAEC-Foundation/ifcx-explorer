import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";

/** Native preferences in a fresh capture context; no changes to the user's browser. */
export function englishVideoPreferences() {
  localStorage.setItem("openaec-ifcx-language", "en");
  localStorage.setItem("openaec-ifcx-theme", "light");
  localStorage.setItem("ops-locale", "en");
  localStorage.setItem("opencadstudio.automation", "1");
  localStorage.setItem(
    "opencadstudio.settings",
    JSON.stringify({
      settings: {
        language: "en-US",
        ui_scale_percent: 100,
        cliprompt_lines: 0,
        commandline_fade_ms: 0,
      },
    }),
  );
}

/** The pinned Iced web build mis-scales its canvas at DPR2. Capture OCS natively
 * at DPR1 instead of enlarging its bitmap or modifying the rendered screenshot. */
export async function captureEnglishCad(browser, base, out, report) {
  const page = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
    locale: "en-US",
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(englishVideoPreferences);
  await page.addInitScript(() => {
    window.cadAcks = [];
    window.addEventListener("message", (e) => {
      if (e.data?.channel === "ocdraw-ocs") window.cadAcks.push(e.data.status);
    });
  });
  try {
    await page.goto(base + "?cad-preload=off");
    await page
      .locator("#message")
      .filter({ hasText: /elements validated/ })
      .waitFor({ timeout: 150000 });
    await page.locator('[data-tab="checks"]').click();
    await page
      .locator('[data-structural-report="/structural/foundation-b1"]')
      .click();
    await page.locator("[data-report] [data-drawing-sheet]").click();
    await page.waitForFunction(
      () => window.cadAcks.includes("selected"),
      null,
      { timeout: 150000 },
    );
    assert.equal(await page.locator("#sheet").inputValue(), "/cad/d8");
    await page.locator(".cad-expand").click();
    const cad = await (
      await page.locator(".cad-frame").elementHandle()
    ).contentFrame();
    await cad.evaluate(async () => {
      const { createOcsControl } = await import("/ocs/app/ocs-messages.mjs");
      window.videoControl = createOcsControl(window.wasmBindings);
      const reply = await window.videoControl({
        op: "start",
        cmd: "CLEANSCREEN",
      });
      if (!reply.ok) throw Error(reply.error);
    });
    await cad.waitForFunction(async () => {
      const s = await window.videoControl({ op: "state" });
      return s.viewport_size[0] > 1500 && s.viewport_size[1] > 700;
    });
    const capture = async (name, room = false) => {
      const native = await cad.evaluate(async (room) => {
        const control = window.videoControl,
          state = await control({ op: "state" }),
          handles = state.selection;
        if (!handles.length) throw Error("No linked CAD selection to capture");
        // The beam has correspondence in multiple source views. Frame its first
        // source representation, then restore the complete linked selection.
        const request = async (r) => {
          const reply = await control(r);
          if (!reply.ok) throw Error(reply.error);
          return reply;
        };
        await request({
          op: "select",
          handles: room ? handles : handles.slice(0, 4),
        });
        await request({ op: "start", cmd: "ZOOM OBJECT" });
        await request({ op: "start", cmd: "ZOOM" });
        await request({
          op: "input",
          kind: "token",
          text: room ? "0.15X" : "0.65X",
        });
        await request({ op: "select", handles });
        await new Promise((r) =>
          requestAnimationFrame(() => requestAnimationFrame(r)),
        );
        const after = await control({ op: "state" });
        if (
          after.command ||
          after.modal ||
          JSON.stringify([...after.selection].sort()) !==
            JSON.stringify([...handles].sort())
        )
          throw Error(
            "CAD capture did not retain the complete linked selection",
          );
        return {
          dpr: devicePixelRatio,
          locale: document.documentElement.lang,
          preferences: JSON.parse(
            localStorage.getItem("opencadstudio.settings"),
          )?.settings?.language,
          viewport: after.viewport_size,
          selection: after.selection,
          documentId: after.document_id,
          layout: after.layout,
          camera: after.camera,
        };
      }, room);
      assert.equal(native.dpr, 1);
      assert.equal(native.preferences, "en-US");
      assert.ok(native.viewport[0] > 1500 && native.viewport[1] > 700);
      await page
        .locator("#cad-panel")
        .screenshot({ path: `${out}/${name}.png` });
      await writeFile(`${out}/${name}.json`, JSON.stringify(native, null, 2));
      return native;
    };
    const beam = await capture("03-beam-drawing");
    const roomCount = await page.evaluate(
      () => window.cadAcks.filter((s) => s === "selected").length,
    );
    await page.locator(".cad-expand").click();
    await page.locator('[data-tab="spaces"]').click();
    await page
      .locator('#domain-content [data-select="/spaces/0.16"]')
      .first()
      .click();
    await page.locator('[data-tab="checks"]').click();
    await page.locator('[data-calculation-view="daylight"]').click();
    const daylight = page.locator('[data-environmental-report="/environmental/daylight/ground/0.16"]');
  if (await daylight.isVisible()) await daylight.click();
  else assert.equal(await daylight.getAttribute("aria-current"), "true");
    await page
      .locator("[data-environmental-detail] [data-drawing-sheet]")
      .first()
      .click();
    await page.waitForFunction(
      () => document.querySelector("#sheet")?.value === "/cad/d1",
      null,
      { timeout: 120000 },
    );
    await page.waitForFunction(
      (before) =>
        window.cadAcks.filter((s) => s === "selected").length > before,
      roomCount,
      { timeout: 120000 },
    );
    const before = beam.documentId;
    await cad.waitForFunction(
      async (before) =>
        (await window.videoControl({ op: "state" })).document_id !== before,
      before,
      { timeout: 120000 },
    );
    await page.locator(".cad-expand").click();
    const room = await capture("10-room-drawing", true);
    report.cadCaptures = {
      resolution: "native DPR1; no upscaling",
      language: "en-US",
      beam,
      room,
    };
    assert.deepEqual(errors, []);
  } catch (error) {
    await page.screenshot({ path: `${out}/cad-capture-failure.png` });
    throw error;
  } finally {
    await page.close();
  }
}
