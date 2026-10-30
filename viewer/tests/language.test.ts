import { test } from "node:test";
import assert from "node:assert/strict";
import {
  detectLanguage,
  readLanguagePreference,
  resolveLanguage,
  setLanguagePreference,
  getLanguage,
  getLocale,
  languageStorageKey,
  ui,
  uiText,
  tr,
} from "../src/i18n/index";
test("automatic language uses first supported browser language, with English fallback", () => {
  assert.equal(detectLanguage(["nl-BE", "en"]), "nl");
  assert.equal(detectLanguage(["fr-FR", "en-AU", "nl"]), "en");
  assert.equal(detectLanguage(["fr", "nl-NL"]), "nl");
  assert.equal(detectLanguage([]), "en");
  assert.equal(detectLanguage(["de"]), "en");
});
test("manual preference overrides detection and survives denied storage", () => {
  assert.equal(resolveLanguage("nl", ["en-US"]), "nl");
  assert.equal(readLanguagePreference({ getItem: () => null }), "auto");
  assert.equal(readLanguagePreference({ getItem: () => "invalid" }), "auto");
  assert.equal(
    readLanguagePreference({
      getItem: () => {
        throw Error("blocked");
      },
    }),
    "auto",
  );
  setLanguagePreference("en", ["nl"], {
    setItem: () => {
      throw Error("blocked");
    },
  });
  assert.equal(getLanguage(), "en");
  assert.equal(getLocale(), "en-GB");
  setLanguagePreference("auto", ["nl-BE"]);
  assert.equal(getLanguage(), "nl");
});
test("preference is persisted under a dedicated setting key", () => {
  const saved: Record<string, string> = {};
  setLanguagePreference("en", ["nl"], {
    setItem: (k, v) => {
      saved[k] = v;
    },
  });
  assert.equal(saved[languageStorageKey], "en");
  assert.equal(
    readLanguagePreference({ getItem: (k) => saved[k] ?? null }),
    "en",
  );
  setLanguagePreference("nl", []);
});
test("UI translation never changes interpolated model names or codes", () => {
  setLanguagePreference("en", []);
  const name = "Fundering";
  assert.equal(
    ui`<h2>Fundering</h2><span>${name}</span>`,
    "<h2>Foundation</h2><span>Fundering</span>",
  );
  assert.equal(tr("Pakket openen"), "Open package");
  assert.equal(uiText("2 bouwdelen · pagina 1"), "2 elements · page 1");
  setLanguagePreference("nl", []);
  assert.equal(
    ui`<h2>Fundering</h2><span>${name}</span>`,
    "<h2>Fundering</h2><span>Fundering</span>",
  );
});

test("fragment matching respects words, Unicode boundaries and literal punctuation", () => {
  setLanguagePreference("en", []);
  assert.equal(uiText("VoorFundering"), "VoorFundering");
  assert.equal(uiText("éFundering"), "éFundering");
  assert.equal(
    uiText("Geen bouwdelen bij deze filters."),
    "No elements match these filters.",
  );
  setLanguagePreference("nl", []);
});

test("CPT chart accessible label is fully translated", () => {
  setLanguagePreference("en", []);
  assert.equal(
    uiText('aria-label="Sondering conusweerstand tegen diepte"'),
    'aria-label="CPT cone resistance versus depth"',
  );
  setLanguagePreference("nl", []);
});

test("native loading counts use translated host labels", () => {
  setLanguagePreference("en", []);
  assert.equal(uiText("22 activiteiten geladen"), "22 activities loaded");
  assert.equal(uiText("36 belastingen geladen"), "36 loads loaded");
  setLanguagePreference("nl", []);
});
