/**
 * Тема интерфейса. Источник правды — настройки аккаунта (/v1/settings.theme);
 * localStorage хранит последнее значение, чтобы public/theme-bootstrap.js
 * выставил тему до первой отрисовки. Ключ и значения обязаны совпадать с ним.
 */
export const THEME_PREFERENCES = ["system", "dark", "light"] as const;
export type ThemePreference = (typeof THEME_PREFERENCES)[number];
export type ResolvedTheme = "dark" | "light";

export const THEME_STORAGE_KEY = "review-hub:theme";
/** Тема до выбора пользователем: прежний вид приложения не меняется. */
export const DEFAULT_THEME_PREFERENCE: ThemePreference = "dark";

export function isThemePreference(value: unknown): value is ThemePreference {
  return (
    typeof value === "string" && (THEME_PREFERENCES as readonly string[]).includes(value)
  );
}

export function resolveTheme(
  preference: ThemePreference,
  systemTheme: ResolvedTheme,
): ResolvedTheme {
  return preference === "system" ? systemTheme : preference;
}
