import { useSyncExternalStore } from "react";
import {
  DEFAULT_THEME_PREFERENCE,
  THEME_STORAGE_KEY,
  isThemePreference,
  resolveTheme,
  type ResolvedTheme,
  type ThemePreference,
} from "./theme";

/** Фон под системными панелями; совпадает с --color-bg и public/theme-bootstrap.js. */
const CHROME_COLOR: Record<ResolvedTheme, `#${string}`> = {
  dark: "#0a0c0b",
  light: "#f4f6f4",
};

const listeners = new Set<() => void>();
let current: ThemePreference | null = null;
let systemListenersBound = false;

function telegramWebApp(): TelegramWebApp | null {
  const webApp = window.Telegram?.WebApp;
  return webApp && typeof webApp.initData === "string" && webApp.initData.length > 0
    ? webApp
    : null;
}

/** В Mini App «системная» тема — тема Telegram, иначе — тема ОС/браузера. */
function readSystemTheme(): ResolvedTheme {
  const scheme = telegramWebApp()?.colorScheme;
  if (scheme === "light" || scheme === "dark") return scheme;
  return window.matchMedia?.("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

function readStoredPreference(): ThemePreference | null {
  try {
    const value = localStorage.getItem(THEME_STORAGE_KEY);
    return isThemePreference(value) ? value : null;
  } catch {
    return null;
  }
}

function storePreference(preference: ThemePreference): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, preference);
  } catch {
    // Хранилище недоступно (приватный режим): тема придёт из аккаунта после входа.
  }
}

function paint(preference: ThemePreference): void {
  const resolved = resolveTheme(preference, readSystemTheme());
  const root = document.documentElement;
  root.dataset.theme = resolved;
  root.style.colorScheme = resolved;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", CHROME_COLOR[resolved]);
  const webApp = telegramWebApp();
  webApp?.setHeaderColor?.(CHROME_COLOR[resolved]);
  webApp?.setBackgroundColor?.(CHROME_COLOR[resolved]);
}

function bindSystemListeners(): void {
  if (systemListenersBound) return;
  systemListenersBound = true;
  const repaintIfSystem = () => {
    if (current === "system") paint(current);
  };
  window
    .matchMedia?.("(prefers-color-scheme: light)")
    .addEventListener?.("change", repaintIfSystem);
  telegramWebApp()?.onEvent?.("themeChanged", repaintIfSystem);
}

export function readThemePreference(): ThemePreference {
  if (typeof window === "undefined") return DEFAULT_THEME_PREFERENCE;
  current ??= readStoredPreference() ?? DEFAULT_THEME_PREFERENCE;
  return current;
}

/** Применяет и запоминает тему на устройстве. В аккаунт не пишет. */
export function applyThemePreference(preference: ThemePreference): void {
  if (typeof window === "undefined") return;
  bindSystemListeners();
  const changed = preference !== current;
  current = preference;
  storePreference(preference);
  paint(preference);
  if (changed) for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useThemePreference(): ThemePreference {
  return useSyncExternalStore(
    subscribe,
    readThemePreference,
    () => DEFAULT_THEME_PREFERENCE,
  );
}
