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
  referenceTitle,
  referenceRoomTitle,
  referenceActivityTitle,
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

test("known reference titles translate while other names and source strings remain intact", () => {
  setLanguagePreference("en", []);
  const names = {
    "OpenAEC Referentieschool": "OpenAEC Reference School",
    "Begane grond · BP-21 · Demo": "Ground floor · BP-21 · Demo",
    "Eerste verdieping · BP-22 · Demo": "First floor · BP-22 · Demo",
    "Dak · BP-23 · Demo": "Roof · BP-23 · Demo",
    "Palenplan · PP-21 · Demo": "Pile plan · PP-21 · Demo",
    "Constructieve plattegronden · CP-21 · Demo":
      "Structural plans · CP-21 · Demo",
    "Doorsneden A–B–C · BDS-21 · Demo": "Sections A–B–C · BDS-21 · Demo",
  };
  for (const [source, expected] of Object.entries(names))
    assert.equal(referenceTitle(source), expected);
  assert.equal(
    referenceTitle("Begane grond privéproject"),
    "Begane grond privéproject",
  );
  assert.equal(referenceTitle("constructor"), "constructor");
  assert.equal(referenceTitle("toString"), "toString");
  setLanguagePreference("nl", []);
  for (const source of Object.keys(names))
    assert.equal(referenceTitle(source), source);
});

test("all reference storeys, categories and space uses have English display names", () => {
  setLanguagePreference("en", []);
  for (const [nl, en] of Object.entries({
    "Begane grond": "Ground floor",
    "Eerste verdieping": "First floor",
    Dakniveau: "Roof level",
    "Hoog dak": "Upper roof",
  }))
    assert.equal(referenceTitle(nl), en);
  for (const [nl, en] of Object.entries({
    Daken: "Roofs",
    Draagconstructie: "Structure",
    Fundering: "Foundation",
    "Gevels en kozijnen": "Facades and frames",
    Installaties: "Building services",
    "Overige bouwdelen": "Other elements",
    "Trappen en leuningen": "Stairs and railings",
    "Vloeren en afwerking": "Floors and finishes",
    Wanden: "Walls",
    Verkeersruimte: "Circulation space",
    Verblijfsruimte: "Habitable room",
    verblijfsruimte: "Habitable room",
    Opslagruimte: "Storage space",
    Bergruimte: "Storage space",
    "Techniek ruimte": "Technical room",
    "Technische ruimte": "Technical room",
    Toiletruimte: "Toilet room",
  }))
    assert.equal(tr(nl), en);
  assert.equal(
    referenceRoomTitle("0.16 · Groepsruimte 7"),
    "0.16 · Classroom 7",
  );
  assert.equal(
    referenceRoomTitle("0.11 · Groepsruimte 6a / Aula"),
    "0.11 · Classroom 6a / Hall",
  );
  assert.equal(referenceRoomTitle("1.03 · Teamkamer"), "1.03 · Staff room");
  assert.equal(
    referenceRoomTitle("1.06 · CV ruimte (t.b.v. bestaande bouw)"),
    "1.06 · Heating room (existing building)",
  );
  assert.equal(referenceRoomTitle("0.03 · Gang"), "0.03 · Corridor");
  assert.equal(
    referenceActivityTitle("ground · Trappen en leuningen"),
    "Ground floor · Stairs and railings",
  );
  assert.equal(tr("Ruimte"), "Room");
  assert.equal(tr("constructor"), "constructor");
  assert.equal(tr("toString"), "toString");
  assert.equal(
    tr("Ongeldige CAD-objectkoppeling"),
    "Invalid CAD object association",
  );
  assert.equal(
    tr("Projectsessie is gesloten."),
    "The project session is closed.",
  );
  assert.equal(
    uiText("Tarieven, werkdatums en eigengewichtformules zijn illustratief."),
    "Rates, work dates and self weight formulae are illustrative.",
  );
  assert.equal(
    referenceRoomTitle("0.03 · Gang privéproject"),
    "0.03 · Gang privéproject",
  );
  setLanguagePreference("nl", []);
  assert.equal(referenceTitle("Begane grond"), "Begane grond");
  assert.equal(
    referenceRoomTitle("0.16 · Groepsruimte 7"),
    "0.16 · Groepsruimte 7",
  );
  assert.equal(tr("Trappen en leuningen"), "Trappen en leuningen");
});
