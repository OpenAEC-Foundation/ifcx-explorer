export const themes = [
  ["light", "Licht"],
  ["dark", "Donker"],
  ["blueprint", "Blueprint"],
  ["high-contrast-dark", "Hoog contrast donker"],
  ["high-contrast-light", "Hoog contrast licht"],
] as const;
export type ThemeName = (typeof themes)[number][0];
const key = "openaec-ifcx-theme";
export function readTheme(
  storage: Pick<Storage, "getItem">,
  prefersDark: boolean,
): ThemeName {
  try {
    const value = storage.getItem(key);
    if (themes.some(([name]) => name === value)) return value as ThemeName;
  } catch {
    /* Storage may be unavailable in a private/embedded browser. */
  }
  return prefersDark ? "dark" : "light";
}
export function saveTheme(
  storage: Pick<Storage, "setItem">,
  theme: ThemeName,
): void {
  try {
    storage.setItem(key, theme);
  } catch {
    /* The current session can still use its theme. */
  }
}
