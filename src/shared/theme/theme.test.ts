import assert from "node:assert/strict";
import test from "node:test";
import { isThemePreference, resolveTheme } from "./theme.ts";

test("isThemePreference accepts only known values", () => {
  for (const value of ["system", "dark", "light"]) {
    assert.equal(isThemePreference(value), true);
  }
  for (const value of ["", "Dark", "auto", null, undefined, 1, {}]) {
    assert.equal(isThemePreference(value), false);
  }
});

test("resolveTheme follows the system only for the system preference", () => {
  assert.equal(resolveTheme("system", "light"), "light");
  assert.equal(resolveTheme("system", "dark"), "dark");
  assert.equal(resolveTheme("dark", "light"), "dark");
  assert.equal(resolveTheme("light", "dark"), "light");
});
