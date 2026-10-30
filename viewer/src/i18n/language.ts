export type Language = "nl" | "en";
export type LanguagePreference = Language | "auto";
export const languageStorageKey = "openaec-ifcx-language";
let language: Language = "nl";
let preference: LanguagePreference = "auto";
const listeners = new Set<() => void>();
export function detectLanguage(languages: readonly string[]): Language {
  for (const tag of languages) {
    const base = tag.toLowerCase().split(/[-_]/)[0];
    if (base === "nl" || base === "en") return base;
  }
  return "en";
}
export function readLanguagePreference(
  storage: Pick<Storage, "getItem">,
): LanguagePreference {
  try {
    const value = storage.getItem(languageStorageKey);
    if (value === "nl" || value === "en") return value;
  } catch {}
  return "auto";
}
export function resolveLanguage(
  value: LanguagePreference,
  languages: readonly string[],
): Language {
  return value === "auto" ? detectLanguage(languages) : value;
}
export function getLanguage(): Language {
  return language;
}
export function getLanguagePreference(): LanguagePreference {
  return preference;
}
export function getLocale(): string {
  return language === "nl" ? "nl-NL" : "en-GB";
}
export function setLanguagePreference(
  value: LanguagePreference,
  languages: readonly string[],
  storage?: Pick<Storage, "setItem">,
): void {
  const next = resolveLanguage(value, languages),
    changed = next !== language || value !== preference;
  preference = value;
  language = next;
  try {
    storage?.setItem(languageStorageKey, value);
  } catch {}
  if (changed) for (const listener of listeners) listener();
}
export function initializeLanguage(
  storage: Pick<Storage, "getItem">,
  languages: readonly string[],
): void {
  setLanguagePreference(readLanguagePreference(storage), languages);
}
export function onLanguageChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
