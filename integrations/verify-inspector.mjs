import assert from "node:assert/strict";
import path from "node:path";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE || "playwright"
);
const url = process.env.IFCX_INSPECT_URL || "http://127.0.0.1:5173/";
const coreUrl = "/generated/inspector/ifcx_inspector_wasm_bg.wasm";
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
  assert.equal(await find(".core-badge").count(), 1);
  assert.ok(
    !requests.some(
      ([, u]) => u.includes("/three/") || u.includes("three.module"),
    ),
  );
  await click("#table");
  await find("#table-key").selectOption({
    label: "openaec::planning::activity · 1",
  });
  assert.match(await text(".table-scroll"), /endExclusive/);
  assert.match(await text(".table-scroll"), /2027-01-13/);
  await click(".table-scroll tbody tr button");
  assert.match(await text("h2"), /Buitenwand noord lijmen/);
  await click("#back");
  await click("#graph");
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
  // Open several files together and inspect each winner and overridden source.
  const input = (name, value) => ({
    name,
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        header: {},
        data: [{ path: "a", attributes: { "demo::dist": value } }],
        schemas: { "demo::dist": { value: { dataType: "Real", unit: "cm" } } },
      }),
    ),
  });
  for (const id of ["#file", "#append"])
    assert.equal(await find(id).getAttribute("accept"), null);
  await open(
    ["ifccad", "ifcpp", "ifcp", "ifccalc"].map((ext, i) =>
      input("project." + ext, i),
    ),
  );
  await find('.layer-file[title="project.ifccalc"]').waitFor();
  assert.match(await text("#details"), /3 cm/);
  await find("#append").setInputFiles(input("project.other", 17));
  await find('.layer-file[title="project.other"]').waitFor();
  assert.match(await text("#details"), /17 cm/);
  await open({
    ...input("legacy.ifcpp", 1),
    buffer: Buffer.from('{"application":"legacy"}'),
  });
  await find("#error").waitFor();
  assert.match(await text("#error"), /legacy.ifcpp.*IFCX/);
  assert.match(await text("#details"), /17 cm/);
  const first = input("original.ifcx", 21),
    second = input("revision.ifcx", 42);
  await open([first, second]);
  const details = find("#details .origin").first();
  await details.filter({ hasText: "revision.ifcx" }).waitFor();
  assert.match(await text("#details"), /42 cm/);
  await details.click();
  assert.match(await text(".origin-value[data-current=true]"), /revision.ifcx/);
  assert.match(
    await text(".origin-value[data-current=false]"),
    /original.ifcx/,
  );
  await click(".origin-value[data-current=false] button");
  assert.equal((await source()).attributes["demo::dist"], 21);
  assert.match(
    await text("#contribution option:checked"),
    /original.ifcx.*data\[0\]/,
  );
  await click('[data-index="1"] [data-action="up"]');
  assert.match(await text("#details"), /21 cm/);
  await click('[data-index="1"] input');
  assert.match(await text("#details"), /42 cm/);
  assert.equal(await find("#details .origin b").count(), 0);
  await click('[data-index="1"] [data-action="remove"]');
  assert.equal(await text("#filename"), "revision.ifcx");
  await find("#append").setInputFiles(first);
  await details.filter({ hasText: "original.ifcx" }).waitFor();
  assert.match(await text("#details"), /21 cm/);
  await open([
    {
      name: "invalid.ifcx",
      mimeType: "application/json",
      buffer: Buffer.from('{"header":{},"data":[{}]}'),
    },
    second,
  ]);
  await find("#error").waitFor();
  assert.match(await text("#error"), /invalid.ifcx/);
  assert.match(await text("#details"), /21 cm/);
  const dropped = await page.evaluateHandle(() => {
    const dt = new DataTransfer();
    for (const n of ["one", "two"])
      dt.items.add(
        new File(
          [JSON.stringify({ header: {}, data: [{ path: n }] })],
          n + ".ifcp",
        ),
      );
    return dt;
  });
  await page.dispatchEvent("body", "drop", { dataTransfer: dropped });
  await find('.layer-file[title="two.ifcp"]').waitFor();
  assert.equal(await text("#count"), "2");

  const uri =
    "https://github.com/OpenAEC-Foundation/ifcx-schema/releases/download/v2026.52.1/openaec.ifcx";
  await open({
    ...input("local.ifcx", 1),
    buffer: Buffer.from(
      JSON.stringify({
        header: { openaecSchema: "2026.52.0" },
        imports: [{ uri }],
        schemas: { "openaec::label": { value: { dataType: "Integer" } } },
        data: [{ path: "item", attributes: { "openaec::label": 12 } }],
      }),
    ),
  });
  await find('.layer-file[title="local.ifcx"]').waitFor();
  assert.match(await text(".layer-version"), /2026\.52\.1 · Versieverschil/);
  await click("#summary");
  await click('#modal [data-key="openaec::label"]');
  assert.equal(await find("#compare-layer").inputValue(), "2026.52.1");
  assert.match(await text("#definition .changed"), /Integer.*String/);
  await click("#close");
  await open({
    ...input("foundation.ifcpp", 1),
    buffer: Buffer.from(
      JSON.stringify({
        header: {},
        imports: [{ uri }],
        data: [
          {
            path: "pile",
            attributes: {
              "openaec::foundation::pile": {
                loadPoint: "point",
                pileSize: 290,
                tipLevel: -17.5,
              },
            },
          },
          { path: "point" },
        ],
      }),
    ),
  });
  await find('.layer-file[title="foundation.ifcpp"]').waitFor();
  assert.match(await text("#schema"), /2026\.52\.1 · 327/);
  assert.equal(await text("#summary"), "Geen meldingen");
  await click('[data-key="openaec::foundation::pile"]');
  assert.equal(await find("#definition a").getAttribute("href"), uri);
  assert.match(await text("#definition"), /Meegeleverd/);
  await click("#close");
  await click("#file-info");
  assert.equal(await find("#modal a").getAttribute("href"), uri);
  await click("#close");
  await find("#append").setInputFiles(path.join(examples, "voorbeeld.ifcx"));
  await find(".layer-row").nth(1).waitFor();
  await click("#summary");
  assert.match(await text("#modal"), /Schemaversies verschillen/);
  await click("#close");
  await click('[data-index="0"] input');
  assert.match(await text("#schema"), /2026\.52\.0 · 146/);
  await click("#examples");
  await click("#demo-versions");
  await find("#definition table").waitFor();
  assert.equal(await find("#schema-layer").inputValue(), "0");
  assert.equal(await find("#compare-layer").inputValue(), "1");
  assert.match(await text("#definition"), /planning::activity/);
  assert.match(await text("#definition"), /predefinedType/);
  assert.match(await text("#definition"), /DateTime/);
  assert.equal(await text("#summary"), "1 melding");
  await find("#schema-filter").selectOption("different");
  await find("#find-schema").fill("openaec::quantity");
  assert.match(await text("#definition"), /element/);
  await find("#compare-layer").selectOption("");
  assert.match(await text("#schema-count"), /\/ 146$/);
  await click("#close");
  await click("#summary");
  await click("[data-compare]");
  assert.equal(await find("#compare-layer").inputValue(), "1");
  await click("#close");
  await click('[data-index="1"] input');
  assert.equal(await text("#summary"), "Geen meldingen");
  await click('[data-index="1"] .layer-version');
  assert.equal(await find("#schema-layer").inputValue(), "1");
  assert.equal(await text("#schema-count"), "327 / 327");
  await find("#schema-filter").selectOption("used");
  assert.ok((await find("#keys button").count()) > 0);
  await click("#close");
  assert.equal(await find('[data-index="1"] input').isChecked(), false);
  await click('[data-index="1"] [data-action="up"]');
  assert.match(await text('[data-index="0"] .layer-version'), /2026\.52\.1/);
  if (process.env.IFCX_RELEASE_EXAMPLES) {
    for (const [file, count] of [
      ["heiwerk.ifcx", "14"],
      ["voorbeeld.ifcx", "4"],
    ]) {
      await open(path.join(process.env.IFCX_RELEASE_EXAMPLES, file));
      await find("#schema").filter({ hasText: "2026.52.1" }).waitFor();
      await find("#filename").filter({ hasText: file }).waitFor();
      assert.equal(await text("#count"), count);
      assert.equal(await text("#summary"), "Geen meldingen");
    }
  }
  if (process.env.IFCX_REPO) {
    const repo = process.env.IFCX_REPO;
    await open(
      ["base", "annotation"].map((f) =>
        path.join(repo, "examples/shared-path", f + ".ifcx"),
      ),
    );
    await find('.layer-file[title="annotation.ifcx"]').waitFor();
    assert.equal(await text("#count"), "1");
    assert.equal(await find("#details .origin").count(), 2);
    await click("#code");
    assert.deepEqual(
      [await source()],
      JSON.parse(
        readFileSync(path.join(repo, "conformance/shared-path.json"), "utf8"),
      ),
    );
  }
  if (process.env.IFC5_REPO) {
    const hello = path.join(
      process.env.IFC5_REPO,
      "examples/Hello Wall/hello-wall",
    );
    await open(
      ["", "-add-fire-rating-30", "-add-fire-rating-60"].map(
        (f) => hello + f + ".ifcx",
      ),
    );
    await find(
      '.layer-file[title="hello-wall-add-fire-rating-60.ifcx"]',
    ).waitFor();
    const fire = find("#details .field").filter({ hasText: "FireRating" });
    assert.equal(await text("#count"), "27");
    assert.match(await fire.innerText(), /60.ifcx[\s\S]*R60/);
    await click('[data-index="2"] [data-action="up"]');
    assert.match(await fire.innerText(), /30.ifcx[\s\S]*R30/);
    await click('[data-index="2"] input');
    assert.match(await fire.innerText(), /60.ifcx[\s\S]*R60/);

    await open([hello + ".ifcx", hello + "-add-specific-fire-rating.ifcx"]);
    const field = (key) => find(".compare tbody tr").filter({ hasText: key });
    const rating = field("FireRating");
    await rating.waitFor();
    assert.equal(await text("#count"), "27");
    assert.deepEqual(await find(".compare thead button").allTextContents(), [
      "TypeWT01",
      "InstantieWindow",
      "InstantieWindow_001",
    ]);
    const values = () => rating.locator("td strong").allTextContents();
    assert.deepEqual(await values(), ["R30", "R30", "R60"]);
    assert.deepEqual(await rating.locator(".role").allTextContents(), [
      "Van type",
      "Eigen",
    ]);
    assert.deepEqual(await field("Height").locator(".role").allTextContents(), [
      "Van type",
      "Van type",
    ]);
    assert.deepEqual(
      await field("IsExternal").locator(".role").allTextContents(),
      ["Eigen", "Eigen"],
    );
    await rating.locator("button").nth(1).click();
    assert.match(
      await text(".origin-value"),
      /Type · WT01[\s\S]*data\[0\][\s\S]*R30/,
    );
    await click("#close");
    await rating.locator("button").nth(2).click();
    assert.match(
      await text(".origin-value[data-current=true]"),
      /Instantie[\s\S]*data\[1\][\s\S]*Wall\/Window_001[\s\S]*R60/,
    );
    await click(".origin-value[data-current=false] button");
    assert.equal((await source()).path, "25503984-6605-43a1-8597-eae657ff5bea");
    await click("#inheritance");
    await click('[data-index="1"] input');
    assert.equal(await rating.count(), 0);
    assert.equal(await text("#details h2"), "Window_001");
    await click('[data-index="1"] input');
    assert.deepEqual(await values(), ["R30", "R30", "R60"]);
    await page.setViewportSize({ width: 390, height: 812 });
    assert.ok(
      await find(".table-wrap").evaluate(
        (el) => el.scrollWidth <= el.clientWidth,
      ),
    );
    await page.setViewportSize({ width: 1440, height: 870 });
    await find("#append").setInputFiles(
      path.join(path.dirname(hello), "advanced/add-2nd-storey.ifcx"),
    );
    await find('.layer-file[title="add-2nd-storey.ifcx"]').waitFor();
    assert.equal(await rating.locator(".current strong").innerText(), "R60");
    assert.equal((await values()).filter((x) => x === "R60").length, 1);
    await click('[data-index="2"] [data-action="remove"]');
    assert.deepEqual(await values(), ["R30", "R30", "R60"]);
    await find("#append").setInputFiles(
      path.join(path.dirname(hello), "advanced/3rd-window.ifcx"),
    );
    await find('.layer-file[title="3rd-window.ifcx"]').waitFor();
    assert.deepEqual(await values(), ["R30", "R30", "R60", "R30"]);
    await find(".compare thead button").nth(1).click();
    assert.equal(await text("#details h2"), "Window");
    assert.match(await fire.innerText(), /Type · WT01[\s\S]*R30/);
    await click("#examples");
    if (await find("#demo-inheritance").count()) {
      assert.ok(!requests.some(([, u]) => u.includes("/three/")));
      await click("#demo-inheritance");
      await find(".layer-row").nth(2).waitFor({ state: "detached" });
      assert.deepEqual(await values(), ["R30", "R30", "R60"]);
      await click("#examples");
      await click("#demo-3d");
      await find(".model-view canvas").waitFor();
      assert.deepEqual(await find(".rating").allTextContents(), ["R30", "R60"]);
      await click(".model-view .front");
      const box = await find(".model-view canvas").boundingBox();
      const expand = ".model-view .expand";
      const full = async () => {
        await click(expand);
        assert.equal(await find(expand).getAttribute("aria-expanded"), "true");
        assert.deepEqual(await find(".model-view canvas").boundingBox(), {
          x: 0,
          y: 0,
          ...page.viewportSize(),
        });
      };
      await full();
      await click(expand);
      assert.deepEqual(await find(".model-view canvas").boundingBox(), box);
      await full();
      await find(".rating").first().click();
      await page.keyboard.press("Escape");
      assert.deepEqual(await find(".model-view canvas").boundingBox(), box);
      assert.equal(await text("#details h2"), "Window");
      await click(".model-view .reset");
      const scale = box.width / (10 * 1.18);
      for (const [x, title] of [
        [2.218, "Window"],
        [5.397, "Window_001"],
        [8, "Wall"],
      ]) {
        await page.mouse.click(
          box.x + box.width / 2 + (x - 5) * scale,
          box.y + box.height / 2,
        );
        assert.equal(await text("#details h2"), title);
      }
      await find(".rating").first().click();
      assert.match(await fire.innerText(), /Type · WT01[\s\S]*R30/);
      await click("#inheritance");
      assert.deepEqual(await values(), ["R30", "R30", "R60"]);
    } else await click("#close");
  }
  await click("#examples");
  await click("#demo-layers");
  await find('.layer-file[title="wijziging.ifcx"]').waitFor();
  assert.equal(await text("#count"), "4");
  await click("#settings");
  await find("#lang").selectOption("en");
  assert.equal(await text("#open"), "Open");
  assert.match(await text("#filename"), /2 layers/);
  await page.setViewportSize({ width: 390, height: 812 });
  await click('[data-index="0"] .layer-version');
  await find("#compare-layer").selectOption("1");
  assert.match(await text("#definition"), /Identical definition/);
  assert.ok(
    await find(".wide .body").evaluate(
      (el) => el.scrollWidth <= el.clientWidth,
    ),
  );
  await click("#close");
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  assert.deepEqual(errors, []);
  assert.ok(requests.some(([, u]) => new URL(u).pathname === coreUrl));
  assert.deepEqual(
    requests.filter(
      ([method, u]) =>
        method !== "GET" ||
        (!u.startsWith("data:") &&
          (new URL(u).origin !== new URL(url).origin ||
            (new URL(u).pathname !== coreUrl &&
              /\.wasm|\.zip|studios?\/|reference-school|building\.ts/.test(
                u,
              )))),
    ),
    [],
  );
  console.log("Inspector OK", examples, requests.length, "requests");
} finally {
  await browser.close();
}
