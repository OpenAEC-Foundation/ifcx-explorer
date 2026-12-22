import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE || "playwright"
);
const url =
  process.env.IFCX_INSPECT_URL || "http://127.0.0.1:5173/inspect.html";
const examples =
  process.env.IFCX_EXAMPLES ||
  fileURLToPath(new URL("../viewer/src/inspect/samples/", import.meta.url));
const browser = await chromium.launch({
  executablePath: process.env.STUDIO_BROWSER || undefined,
  headless: true,
});
try {
  const page = await browser.newPage({
    locale: "nl-NL",
    viewport: { width: 1440, height: 870 },
  });
  page.setDefaultTimeout(7500);
  const errors = [],
    requests = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("response", (response) => {
    if (response.status() >= 400) errors.push(response.url());
  });
  page.on("request", (r) => requests.push([r.method(), r.url()]));
  await page.goto(url);
  const find = (s) => page.locator(s);
  const click = (s) => find(s).click();
  const text = (s) => find(s).innerText();
  const open = (file) => find("#file").setInputFiles(file);
  await find(".node").first().waitFor();
  assert.equal(await text("#count"), "4");
  await click('[data-key="bsi::ifc::prop::Height"]');
  assert.match(await text("#definition"), /Real/);
  await find("#find-schema").fill("planning::activity");
  assert.match(await text("#definition"), /endExclusive/);
  await click("#close");
  await click("#examples");
  await click("#demo1");
  await find(".floor").waitFor();
  assert.equal(await text("#count"), "166");
  await open(path.join(examples, "voorbeeld.ifcx"));
  await find("#filename").filter({ hasText: "voorbeeld.ifcx" }).waitFor();
  await click('.node[data-path="hoeveelheid-1"]');
  assert.match(await text("#details"), /2.1 m3/);
  await click("#code");
  assert.match(await text("#canvas"), /5.0 \* 2.8/);
  await click("#back");
  assert.match(await text("#details"), /Kalkzandsteen/);
  await open(path.join(examples, "ifccad-huis.ifcx"));
  await find(".floor").waitFor();
  assert.equal(await find(".floor [data-path]").count(), 91);
  await click("#in");
  const zoom = await text("#percent");
  await click('.floor [data-path="/cad/d1/e74"] text');
  assert.equal(await text("h2"), "Living room");
  assert.equal(await text("#percent"), zoom);
  await click("#summary");
  assert.equal(await find("dialog .issue").count(), 9);
  await click("dialog .issue:first-of-type");
  assert.equal(await text(".identity code"), "/cad/d1");
  assert.ok(await find("#notice-0").isVisible());
  await click("#graph");
  await click("#all-links");
  await click("#close");
  await find("#search").fill("e37");
  await click('#list [data-path="/cad/d1/e37"]');
  await click('#details [data-path="/cad/d1/block/1"]');
  assert.match(await text("h2"), /Window/);
  await open({
    name: "broken.ifcx",
    mimeType: "application/json",
    buffer: Buffer.from("{"),
  });
  await find("#error").waitFor();
  assert.equal(await text("#filename"), "ifccad-huis.ifcx");
  await open({
    name: "test.ifcx",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        header: {},
        imports: [{ uri: "https://invalid.example/untrusted" }],
        schemas: { "demo::dist": { value: { dataType: "Real", unit: "cm" } } },
        data: [
          {
            path: "a",
            attributes: { "demo::dist": 5, "vendor::note": "<img src=x>" },
          },
          { path: "other" },
          { path: "a", attributes: { "demo::dist": 23 } },
        ],
      }),
    ),
  });
  await find("#filename").filter({ hasText: "test.ifcx" }).waitFor();
  assert.match(await text("#details"), /23 cm/);
  assert.match(await text("#details"), /<img src=x>/);
  assert.equal(await find("#details img").count(), 0);
  assert.equal(await text("#count"), "2");
  await click("#sources");
  assert.equal(await find("#contribution option").count(), 3);
  const source = async () => JSON.parse(await text("#canvas pre"));
  assert.equal((await source()).attributes["demo::dist"], 23);
  await find("#contribution").selectOption("0");
  assert.equal((await source()).attributes["demo::dist"], 5);
  await find("#contribution").selectOption("2");
  assert.deepEqual((await source()).attributes, { "demo::dist": 23 });
  await click("#settings");
  await find("#lang").selectOption("en");
  assert.equal(await text("#open"), "Open file");
  assert.equal(await text("#filename"), "test.ifcx");
  await page.setViewportSize({ width: 390, height: 812 });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  assert.deepEqual(errors, []);
  assert.deepEqual(
    requests.filter(
      ([method, u]) =>
        method !== "GET" ||
        (!u.startsWith("data:") &&
          (new URL(u).origin !== new URL(url).origin ||
            /\.wasm|\.zip|studios?\/|reference-school|building\.ts|three\.module/.test(
              u,
            ))),
    ),
    [],
  );
  console.log("Inspector OK", examples, requests.length, "requests");
} finally {
  await browser.close();
}
