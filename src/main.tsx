import { createRoot, hydrateRoot } from "react-dom/client";
import { App } from "@/app/App";
import { readTelegramInitData, readTelegramLanguageCode } from "@/shared/platform";
import {
  isLocale,
  localeFromLanguageCode,
  setLocaleProvider,
  type Locale,
} from "@/shared/i18n";
import { readStoredLocale } from "@/shared/i18n/LocaleProvider";
import { getAccessToken } from "@/shared/api/session";
import { applyThemePreference, readThemePreference } from "@/shared/theme";
import "@/app/styles/index.css";

const rootElement = document.getElementById("root");

if (!rootElement) {
  throw new Error("Root element #root not found");
}

/**
 * Стартовый язык. Гидратация обязана совпасть с SSR, поэтому гость получает
 * язык из <html lang>, выставленного сервером по Accept-Language. Без
 * гидратации (Mini App, вход по токену) — последний язык аккаунта, затем язык
 * Telegram. Язык из настроек аккаунта применяет AccountLocaleSync после входа.
 */
function resolveClientLocale(hydrating: boolean): Locale {
  const documentLang = document.documentElement.lang;
  const serverLocale: Locale = isLocale(documentLang) ? documentLang : "ru";
  if (hydrating) return serverLocale;
  return (
    readStoredLocale() ??
    localeFromLanguageCode(readTelegramLanguageCode()) ??
    serverLocale
  );
}

function start(root: HTMLElement) {
  const stateElement = document.getElementById("__REVIEW_SSR__");
  const authenticatedStart = Boolean(readTelegramInitData() || getAccessToken());
  const locale = resolveClientLocale(
    !authenticatedStart && Boolean(stateElement?.textContent),
  );
  setLocaleProvider(() => locale);
  document.documentElement.lang = locale;
  // public/theme-bootstrap.js уже выставил тему; здесь — слушатели системной
  // темы и цвета Telegram, которые доступны только после загрузки SDK.
  applyThemePreference(readThemePreference());
  if (authenticatedStart) {
    // Авторизация начинается с прелоудера, без гидратации гостевого интерфейса.
    root.replaceChildren();
    createRoot(root).render(<App />);
  } else if (stateElement?.textContent) {
    const dehydratedState = JSON.parse(stateElement.textContent);
    hydrateRoot(root, <App dehydratedState={dehydratedState} />);
  } else {
    createRoot(root).render(<App />);
  }
}

// Внутри Mini App SDK грузится асинхронно (public/telegram-bootstrap.js), а
// приложение читает window.Telegram.WebApp синхронно — стартуем после него.
const telegramSdk = window.__reviewTelegramSdk;
if (telegramSdk) void telegramSdk.then(() => start(rootElement));
else start(rootElement);
