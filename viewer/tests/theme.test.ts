import { test } from "node:test";
import assert from "node:assert/strict";
import { themes, readTheme, saveTheme } from "../src/theme.ts";
test("all five Blueprint themes survive preference loading", () => {
  assert.equal(themes.length, 5);
  for (const [theme] of themes)
    assert.equal(readTheme({ getItem: () => theme }, false), theme);
});
test("invalid or unavailable storage falls back to system preference", () => {
  assert.equal(readTheme({ getItem: () => null }, true), "dark");
  assert.equal(readTheme({ getItem: () => "<invalid>" }, false), "light");
  assert.equal(
    readTheme(
      {
        getItem: () => {
          throw new Error("blocked");
        },
      },
      true,
    ),
    "dark",
  );
  assert.doesNotThrow(() =>
    saveTheme(
      {
        setItem: () => {
          throw new Error("blocked");
        },
      },
      "blueprint",
    ),
  );
});
test("chosen theme is stored locally", () => {
  const values = new Map<string, string>();
  saveTheme(
    {
      setItem: (key, value) => {
        values.set(key, value);
      },
    },
    "blueprint",
  );
  assert.equal(values.get("openaec-ifcx-theme"), "blueprint");
});
