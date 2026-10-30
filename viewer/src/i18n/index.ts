import { english } from "./en";
import { getLanguage } from "./language";
export * from "./language";
export function tr(source: string): string {
  return getLanguage() === "en" ? (english[source] ?? source) : source;
}
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const fragments = new RegExp(
  "(?<![\\p{L}\\p{N}_])(?:" +
    Object.keys(english)
      .sort((a, b) => b.length - a.length)
      .map(escape)
      .join("|") +
    ")(?![\\p{L}\\p{N}_])",
  "gu",
);
/** Only source-authored UI text: never call this on model names or project data. */
export function uiText(source: string): string {
  return getLanguage() === "en"
    ? source.replace(fragments, (key) => english[key])
    : source;
}
const cache = new WeakMap<TemplateStringsArray, readonly string[]>();
/** Translate static UI fragments; interpolated project data is preserved verbatim. */
export function ui(
  strings: TemplateStringsArray,
  ...values: unknown[]
): string {
  let parts: readonly string[] = strings;
  if (getLanguage() === "en") {
    let translated = cache.get(strings);
    if (!translated) {
      translated = strings.map(uiText);
      cache.set(strings, translated);
    }
    parts = translated;
  }
  return parts
    .map((part, i) => part + (i < values.length ? String(values[i]) : ""))
    .join("");
}

/** Display aliases for the curated reference only; IFCX attributes and IDs stay untouched. */
export function referenceTitle(source: string): string {
  if (getLanguage() !== "en") return source;
  const titles: Record<string, string> = {
    Referentieschool: "Reference School",
    "OpenAEC Referentieschool": "OpenAEC Reference School",
    "Begane grond · BP-21 · Demo": "Ground floor · BP-21 · Demo",
    "Eerste verdieping · BP-22 · Demo": "First floor · BP-22 · Demo",
    "Dak · BP-23 · Demo": "Roof · BP-23 · Demo",
    "Palenplan · PP-21 · Demo": "Pile plan · PP-21 · Demo",
    "Constructieve plattegronden · CP-21 · Demo":
      "Structural plans · CP-21 · Demo",
    "Doorsneden A–B–C · BDS-21 · Demo": "Sections A–B–C · BDS-21 · Demo",
  };
  return Object.hasOwn(titles, source) ? titles[source] : source;
}
