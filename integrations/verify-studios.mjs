import { mkdir, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE || "playwright"
);
const output = process.env.STUDIO_TEST_OUTPUT || "./studio-verification";
await mkdir(output, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.STUDIO_BROWSER || undefined,
  headless: true,
  args: ["--enable-unsafe-swiftshader", "--disable-gpu-sandbox"],
});
const context = await browser.newContext({
  viewport: { width: 1600, height: 1000 },
  locale: "nl-NL",
});
await context.addInitScript(() =>
  window.addEventListener("message", (e) => {
    if (
      e.data?.protocol === "openaec-ifcx-handoff" &&
      e.data?.type === "project"
    )
      window.__nativeTestInput = e.data.file.contents;
  }),
);
const page = await context.newPage();
page.setDefaultTimeout(65000);
const errors = [];
context.on("page", (p) => p.on("pageerror", (e) => errors.push(String(e))));
page.on("pageerror", (e) => errors.push(String(e)));
const results = {};
try {
  await page.goto("http://127.0.0.1:5173/tests/package-harness.html", { waitUntil: "domcontentloaded" });
  await page
    .locator("#message")
    .filter({ hasText: "2848 bouwdelen" })
    .waitFor({ timeout: 90000 });
  for (const [tab, app] of [
    ["planning", "planner"],
    ["cost", "calc"],
    ["foundation", "pile"],
  ]) {
    await page.locator(`[data-tab="${tab}"]`).click();
    const popupPromise = page.waitForEvent("popup");
    await page.locator("#studio-open").click();
    const popup = await popupPromise;
    await popup
      .locator("#ifcx-integration-status[data-loaded=true]")
      .waitFor({ timeout: 65000 });
    results[app] = await popup.evaluate(async (app) => {
      const assert = (condition, message) => {
        if (!condition) throw Error(message);
      };
      if (app === "calc") {
        const { useAppStore } = await import("/src/state/appStore.ts"),
          { serializeProject, deserializeProject } = await import(
            "/src/services/file/fileService.ts"
          ),
          { recalculateItems } = await import(
            "/src/services/calculation/calculator.ts"
          );
        const state = useAppStore.getState(),
          original = JSON.parse(window.__nativeTestInput);
        const saved = serializeProject(state.schedule, state.items),
          round = deserializeProject(saved),
          rows = recalculateItems(round.items).filter(
            (i) => i.rowType === "begrotingspost",
          ),
          total = rows.reduce((s, i) => s + i.total, 0);
        assert(rows.length === 2703, "Calc row count");
        assert(Math.round(total * 100) === 39744312, `Calc total ${total}`);
        assert(round.schedule.directCostsOnly, "Calc markup flag");
        for (const row of rows) {
          const source = original.items.find((i) => i.id === row.id);
          assert(
            row.ifcGuid === source.ifcGuid && row.notes === source.notes,
            "Calc identity roundtrip",
          );
          assert(
            Math.abs(row.total - source.total) < 0.000001,
            "Calc row amount",
          );
        }
        return { rows: rows.length, total, roundtrip: true };
      }
      if (app === "planner") {
        const { useAppStore } = await import("/src/state/appStore.ts"),
          { buildWriteIFCInput } = await import("/src/state/ifcSaveInput.ts"),
          { writeIFC } = await import("/src/services/ifc/ifcWriter.ts"),
          { readIFC } = await import("/src/services/ifc/ifcReader.ts");
        const state = useAppStore.getState(),
          original = readIFC(window.__nativeTestInput),
          saved = writeIFC(buildWriteIFCInput(state)),
          round = readIFC(saved);
        assert(
          state.tasks.length === 22 && round.tasks.length === 22,
          "Planner tasks",
        );
        assert(
          round.sequences.length === original.sequences.length,
          "Planner dependencies",
        );
        let refs = 0;
        for (const t of state.tasks) {
          const source = JSON.parse(t.description),
            r = round.tasks.find((s) => s.id === t.id);
          assert(
            t.manuallyScheduled && r.manuallyScheduled,
            "Planner manual windows",
          );
          assert(!t.name.includes("\\X2"), "Planner encoded text leaked");
          assert(t.name === r.name, "Planner text roundtrip");
          assert(
            t.time.scheduleStart.startsWith(source.start),
            "Planner start " + t.id + " " + t.time.scheduleStart,
          );
          assert(
            t.time.scheduleFinish.startsWith(source.endExclusive),
            "Planner finish " + t.id + " " + t.time.scheduleFinish,
          );
          assert(r.description === t.description, "Planner model mapping save");
          refs += source.ifcx.elements.length;
        }
        assert(refs > 2000, "Planner physical links");
        return {
          tasks: 22,
          dependencies: round.sequences.length,
          physicalReferences: refs,
          roundtrip: true,
        };
      }
      const {
          readProjectDocumentCore,
          writeProjectDocumentCore,
          calculatePileOptionAnalysisCore,
        } = await import("/src/core/coreClient.ts"),
        { createInitialProjectState } = await import(
          "/src/domain/project/projectState.ts"
        ),
        { captureProjectContent, projectDocumentDraftFromContent } =
          await import("/src/domain/project/projectContent.ts");
      const parsed = await readProjectDocumentCore(window.__nativeTestInput);
      assert(parsed.status === "valid", "Pile native reader");
      const state = createInitialProjectState(
        parsed.project,
        { initializeDefaultPiles: false },
        parsed.keys,
      );
      const analysis = await calculatePileOptionAnalysisCore({
        loadPoints: state.loadPoints,
        cpts: state.cpts,
        bearingCapacities: state.bearingCapacities,
        globalSettings: state.globalCptSelectionSettings,
        settingsByLoadPoint: state.cptSelectionSettingsByLoadPoint,
        manualCptIdsByLoadPoint: state.manualCptIdsByLoadPoint,
        includeCptFrdRows: true,
      });
      const checked = [];
      for (const [id, choice] of state.selectedPileConfigurationsByLoadPoint) {
        const option = analysis.pileOptionsByLoadPointId
          .get(id)
          ?.find(
            (o) =>
              o.configuration.pile_size_mm === choice.pile_size_mm &&
              o.configuration.pile_tip_level_mm === choice.pile_tip_level_mm,
          );
        assert(
          option?.technicalStatus === "valid",
          `Pile ${id}: ${option?.technicalStatus}`,
        );
        checked.push({
          id,
          uc: option.utilization,
          frd: option.governing_frd_kn,
        });
      }
      assert(checked.length === 36, "Pile selected count");
      const saved = await writeProjectDocumentCore(
          projectDocumentDraftFromContent(
            captureProjectContent(state),
            state.activePilePlanId,
          ),
        ),
        round = await readProjectDocumentCore(saved);
      assert(round.status === "valid", "Pile roundtrip");
      const refs = Object.values(
        round.project.user_state.pile_plans[0].selected_piles,
      ).flatMap((p) => p.external_references);
      assert(
        refs.length === 36 &&
          refs.every((r) => r.global_id.startsWith("/elements/")),
        "Pile model references",
      );
      assert(
        round.project.metadata.description.includes("fictief"),
        "Pile marker survives save",
      );
      return {
        loads: 36,
        cpts: 6,
        capacities: 108,
        chosenValid: 36,
        maxUC: Math.max(...checked.map((c) => c.uc)),
        minUC: Math.min(...checked.map((c) => c.uc)),
        roundtrip: true,
      };
    }, app);
    results[app].banner = await popup
      .locator("#ifcx-integration-status")
      .textContent();
    console.log(app, JSON.stringify(results[app]));
    await popup.screenshot({ path: `${output}/${app}.png` });
    await popup.close();
  }
  if (errors.length) throw Error(errors.join("\n"));
  await writeFile(`${output}/results.json`, JSON.stringify(results, null, 2));
  console.log("PASS all three native app readbacks");
} finally {
  await browser.close();
}
