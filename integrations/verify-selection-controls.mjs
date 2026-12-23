import assert from "node:assert/strict";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE || "playwright"
);
const out = process.env.STUDIO_TEST_OUTPUT || ".studio-dev/selection-controls";
await mkdir(out, { recursive: true });
const seed = JSON.parse(
  gunzipSync(
    await readFile(
      new URL(
        "../crates/ifcx-reference/data/building.json.gz",
        import.meta.url,
      ),
    ),
  ),
);
const contexts = JSON.parse(
  await readFile(
    new URL(
      "../crates/ifcx-reference/data/room-contexts.json",
      import.meta.url,
    ),
    "utf8",
  ),
).contexts;
const rooms = new Map();
for (const c of contexts)
  for (const m of c.members) {
    const set = rooms.get(m.element) ?? new Set();
    set.add(c.room);
    rooms.set(m.element, set);
  }
const candidates = [0, 1, 2].map((count) =>
  seed.elements.find(
    (e) =>
      e.mesh &&
      !e.children?.length &&
      (count < 2
        ? (rooms.get(e.id)?.size ?? 0) === count
        : (rooms.get(e.id)?.size ?? 0) > 1),
  ),
);
const browser = await chromium.launch({
  executablePath: process.env.STUDIO_BROWSER,
  headless: true,
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 1100 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.addInitScript(() =>
  localStorage.setItem("openaec-ifcx-language", "nl"),
);
const canvas = page.locator("#viewport canvas");
const report = {
  connections: [],
  escape: false,
  blankClick: false,
  dragPreserves: false,
  rightClickPreserves: false,
  typingPreserves: false,
  dialogPreserves: false,
  emptyDomains: [],
  errors,
};
async function choose(e) {
  await page.locator("#level").selectOption("");
  await page.locator("#category").selectOption("");
  await page.locator("#search").fill(e.name);
  const object = page.locator(`#objects [data-select="${e.id}"]`);
  for (let i = 0; !(await object.count()) && i < 50; i++) {
    const next = page.locator('#tree-pager [data-tree-page="1"]');
    assert.equal(await next.isDisabled(), false);
    await next.click();
  }
  await object.click();
  assert.equal(await canvas.getAttribute("data-selected-path"), e.id);
  return page.locator("#inspector .connections [data-room-connection]");
}
async function empty() {
  assert.equal(await canvas.getAttribute("data-selected-path"), "");
  assert.equal(await canvas.getAttribute("data-highlighted-count"), "0");
  assert.equal(await canvas.getAttribute("data-room-region-cells"), "0");
  assert.equal(await page.locator("#inspector .empty-selection").count(), 1);
  assert.equal(await page.locator("#focus").isDisabled(), true);
  assert.equal(await page.locator("#isolate").isDisabled(), true);
}
try {
  await page.goto(
    (process.env.IFCX_VIEWER_URL || "http://127.0.0.1:5173/tests/package-harness.html") +
      "?cad-preload=off",
  );
  await page
    .locator("#message")
    .filter({ hasText: /gecontroleerd/ })
    .waitFor({ timeout: 120000 });
  for (let i = 0; i < 3; i++) {
    const e = candidates[i];
    assert.ok(e);
    const row = await choose(e),
      count = rooms.get(e.id)?.size ?? 0;
    assert.match(await row.innerText(), /Ruimte/);
    assert.equal(await row.locator("b").innerText(), String(count));
    assert.equal(
      await page.locator("#inspector > section.room-connections").count(),
      0,
    );
    if (i === 0) assert.equal(await row.isDisabled(), true);
    else {
      if (i === 2) {
        assert.equal(await row.evaluate((n) => n.tagName), "DETAILS");
        await row.locator("summary").click();
        assert.equal(await row.locator("[data-room-view]").count(), count);
        await row.screenshot({ path: `${out}/multiple-rooms-nl.png` });
        await row.locator("[data-room-view]").first().click();
      } else await row.click();
      assert.ok(
        (await canvas.getAttribute("data-selected-path")).startsWith(
          "/spaces/",
        ),
      );
    }
    report.connections.push({ element: e.id, count });
  }
  await page.locator("#isolate").click();
  await page.keyboard.press("Escape");
  await empty();
  assert.equal(
    await page.locator("#isolate").getAttribute("aria-pressed"),
    "false",
  );
  report.escape = true;
  for (const tab of ["model", "data", "checks", "spaces"]) {
    await page.locator(`[data-tab="${tab}"]`).click();
    await empty();
    report.emptyDomains.push(tab);
  }
  await choose(candidates[1]);
  await page.locator("#frame").click();
  let box = await canvas.boundingBox();
  await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(
    box.x + box.width * 0.8 + 35,
    box.y + box.height * 0.5 + 25,
    { steps: 5 },
  );
  await page.mouse.up();
  assert.equal(
    await canvas.getAttribute("data-selected-path"),
    candidates[1].id,
  );
  report.dragPreserves = true;
  await canvas.click({
    button: "right",
    position: { x: box.width - 15, y: 60 },
  });
  assert.equal(
    await canvas.getAttribute("data-selected-path"),
    candidates[1].id,
  );
  report.rightClickPreserves = true;
  await page.locator("#search").focus();
  await page.keyboard.press("Escape");
  assert.equal(
    await canvas.getAttribute("data-selected-path"),
    candidates[1].id,
  );
  report.typingPreserves = true;
  await page.locator("#settings-open").click();
  await page.keyboard.press("Escape");
  assert.equal(await page.locator("#settings").evaluate((d) => d.open), false);
  assert.equal(
    await canvas.getAttribute("data-selected-path"),
    candidates[1].id,
  );
  report.dialogPreserves = true;
  await page.locator("#search").fill("");
  await page.locator("#frame").click();
  box = await canvas.boundingBox();
  await canvas.click({ position: { x: box.width - 15, y: 60 } });
  await empty();
  report.blankClick = true;
  await page.locator("#settings-open").click();
  await page.locator("#language").selectOption("en");
  await page.locator("#settings-close").click();
  assert.match(await page.locator("#inspector").innerText(), /No selection/);
  const row = await choose(candidates[1]);
  assert.match(await row.innerText(), /Room/);
  await page.locator("#viewport canvas").focus();
  await page.keyboard.press("Escape");
  await empty();
  assert.deepEqual(errors, []);
  await writeFile(`${out}/report.json`, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
} catch (e) {
  await page.screenshot({ path: `${out}/failure.png` });
  console.error(e);
  process.exitCode = 1;
} finally {
  await browser.close();
}
