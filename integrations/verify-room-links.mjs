import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE || "playwright"
);
const out = process.env.STUDIO_TEST_OUTPUT || ".studio-dev/room-browser";
await mkdir(out, { recursive: true });
const contexts = JSON.parse(
  await readFile(
    new URL(
      "../crates/ifcx-reference/data/room-contexts.json",
      import.meta.url,
    ),
    "utf8",
  ),
).contexts;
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
  window.__roomAcks = [];
  window.addEventListener("message", (e) => {
    if (
      e.data?.channel === "ocdraw-ocs" &&
      ["opened", "selected"].includes(e.data.status)
    )
      window.__roomAcks.push({
        status: e.data.status,
        documentId: e.data.documentId,
      });
  });
});
const report = {
  rooms: [],
  reverseSharedComponent: false,
  calculation3D: false,
  isolation: false,
  filterRecovery: false,
  nativeDrawings: [],
  languages: [],
  themes: [],
  errors,
};
const canvas = page.locator("#viewport canvas");
async function checkRoom(room) {
  await page.locator('[data-tab="spaces"]').click();
  await page.locator(`#domain-content [data-select="${room}"]`).click();
  assert.equal(await canvas.getAttribute("data-selected-path"), room);
  const highlighted = Number(
    await canvas.getAttribute("data-highlighted-count"),
  );
  assert.ok(highlighted > 0, room + " has no visible associated geometry");
  assert.equal(await page.locator("#isolate").isDisabled(), false);
  assert.ok(
    Number(await canvas.getAttribute("data-room-region-cells")) > 0,
    room + " has no active display region",
  );
  assert.ok(
    (await page.locator("#inspector").innerText()).includes(
      "Afgeleide koppelingen",
    ),
  );
  return highlighted;
}
try {
  const url = new URL(process.env.IFCX_VIEWER_URL || "http://127.0.0.1:5173/tests/package-harness.html");
  url.searchParams.set("cad-preload", "off");
  await page.goto(url.href);
  await page
    .locator("#message")
    .filter({ hasText: /gecontroleerd/ })
    .waitFor({ timeout: 120000 });
  for (const c of contexts) {
    const highlighted = await checkRoom(c.room);
    report.rooms.push({
      room: c.room,
      associated: c.members.length,
      visibleHighlighted: highlighted,
    });
  }
  await checkRoom("/spaces/0.03");
  assert.match(await page.locator("#inspector").innerText(), /137,23/);
  assert.match(await page.locator("#inspector").innerText(), /Bronoppervlakte/);
  await page
    .locator(".viewport-wrap")
    .screenshot({ path: `${out}/corridor-0.03-region.png` });
  await page.locator("#search").fill("__no_matching_room_member__");
  assert.equal(await canvas.getAttribute("data-room-region-cells"), "0");
  await page.locator("#search").fill("");
  assert.ok(Number(await canvas.getAttribute("data-room-region-cells")) > 0);
  await page.locator("#level").selectOption("/storeys/first");
  assert.equal(await canvas.getAttribute("data-room-region-cells"), "0");
  await page.locator("#level").selectOption("/storeys/ground");
  report.roomMarkers = true;
  report.markerFilters = true;
  report.corridorSourceAreaM2 = 137.23;
  for (const room of ["/spaces/0.19", "/spaces/1.14"]) {
    await checkRoom(room);
    await page.locator("#isolate").click();
    assert.equal(
      await page.locator("#isolate").getAttribute("aria-pressed"),
      "true",
    );
    assert.ok(Number(await canvas.getAttribute("data-highlighted-count")) > 0);
    await page.locator("#focus").click();
    await page
      .locator(".viewport-wrap")
      .screenshot({ path: `${out}/${room.split("/").pop()}-isolated.png` });
    await page.locator("#isolate").click();
  }
  report.isolation = true;
  // This room references an overhead surface assigned to another source storey.
  await checkRoom("/spaces/1.06");
  await page.locator("#cut").evaluate((input) => {
    input.value = "10";
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.locator("#isolate").click();
  assert.ok(
    Number(await canvas.getAttribute("data-associated-visible-count")) >=
      contexts.find((c) => c.room === "/spaces/1.06").members.length,
  );
  report.crossStoreySurfaces = true;
  await page.locator("#isolate").click();
  // A hidden-category filter and a low cut must not strand a newly selected first-floor room.
  await page.locator("#category").selectOption("Fundering");
  await page.locator("#cut").evaluate((input) => {
    input.value = "0.5";
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.locator("#cut").dispatchEvent("input");
  await checkRoom("/spaces/1.14");
  assert.equal(await page.locator("#category").inputValue(), "");
  assert.ok(Number(await page.locator("#cut").inputValue()) > 3.32);
  report.filterRecovery = true;
  await page.locator('[data-tab="checks"]').click();
  await page.locator('[data-calculation-view="daylight"]').click();
  await page
    .locator(
      '[data-environmental-report="/environmental/daylight/ground/0.19"]',
    )
    .click();
  await page.locator("[data-environmental-detail] [data-show-room]").click();
  assert.equal(await canvas.getAttribute("data-selected-path"), "/spaces/0.19");
  assert.ok(Number(await canvas.getAttribute("data-highlighted-count")) > 0);
  report.calculation3D = true;
  for (const room of ["/spaces/0.19", "/spaces/1.14"]) {
    await checkRoom(room);
    const before = await page.evaluate(
      () => window.__roomAcks.filter((m) => m.status === "selected").length,
    );
    await page.locator("#inspector .connections [data-drawing-sheet]").click();
    await page
      .locator(".cad-status")
      .filter({ hasText: /IFCX geopend/ })
      .waitFor({ timeout: 150000 });
    await page.waitForFunction(
      (n) =>
        window.__roomAcks.filter((m) => m.status === "selected").length > n,
      before,
      { timeout: 120000 },
    );
    assert.equal(await canvas.getAttribute("data-selected-path"), room);
    report.nativeDrawings.push({
      room,
      sheet: await page.locator("#sheet").inputValue(),
      selectionAcknowledged: true,
    });
  }
  const shared = new Map();
  for (const c of contexts)
    for (const m of c.members)
      if (m.role === "wall") {
        const rs = shared.get(m.element) ?? [];
        rs.push(c.room);
        shared.set(m.element, rs);
      }
  const [element, rooms] = [...shared].find(
    ([, rooms]) => rooms.length > 1 && rooms.includes("/spaces/0.19"),
  );
  await checkRoom("/spaces/0.19");
  await page.locator("#inspector .room-connections details summary").click();
  await page
    .locator(`#inspector .room-connections [data-select="${element}"]`)
    .click();
  assert.equal(await canvas.getAttribute("data-selected-path"), element);
  assert.ok((await page.locator("#inspector [data-room-view]").count()) >= 2);
  const roomChoices = page.locator(
    "#inspector .connections details[data-room-connection] summary",
  );
  if (await roomChoices.count()) await roomChoices.click();
  const destination = rooms.find((r) => r !== "/spaces/0.19");
  await page.locator(`#inspector [data-room-view="${destination}"]`).click();
  assert.equal(await canvas.getAttribute("data-selected-path"), destination);
  report.reverseSharedComponent = { element, rooms, destination };
  await page.locator("#settings-open").click();
  await page.locator("#language").selectOption("en");
  await page.locator("#theme").selectOption("dark");
  await page.locator("#settings-close").click();
  assert.ok(
    (await page.locator("#inspector").innerText()).includes(
      "Derived associations",
    ),
  );
  await page
    .locator(".viewport-wrap")
    .screenshot({ path: `${out}/room-en-dark.png` });
  report.languages = ["nl", "en"];
  report.themes = ["light", "dark"];
  report.nativeAcks = await page.evaluate(() => window.__roomAcks);
  assert.deepEqual(errors, []);
  await writeFile(`${out}/report.json`, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ ...report, rooms: report.rooms.length }));
} catch (e) {
  await page.screenshot({ path: `${out}/failure.png` });
  console.error(e);
  console.error(
    await page
      .locator("#message")
      .innerText()
      .catch(() => ""),
  );
  process.exitCode = 1;
} finally {
  await browser.close();
}
