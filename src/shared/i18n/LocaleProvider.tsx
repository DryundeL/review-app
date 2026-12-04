import {
  createContext,
  Fragment,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { getLocale, isLocale, setLocaleProvider, type Locale } from "./index";

const STORAGE_KEY = "review-hub:locale";

type LocaleContextValue = {
  locale: Locale;
  setLocale: (next: Locale) => void;
};

const LocaleContext = createContext<LocaleContextValue>({
  locale: "ru",
  setLocale: () => undefined,
});

/** Последний язык аккаунта: старт без гидратации сразу рисуется на нём. */
export function readStoredLocale(): Locale | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return isLocale(value) ? value : null;
  } catch {
    return null;
  }
}

function storeLocale(locale: Locale): void {
  try {
    localStorage.setItem(STORAGE_KEY, locale);
  } catch {
    // Хранилище недоступно (приватный режим) — язык просто не запомнится.
  }
}

/**
 * Строки берутся через tr() из глобальной локали, а не из контекста, поэтому
 * смена языка перемонтирует дерево (key) — иначе часть компонентов осталась бы
 * на старом языке. Происходит только по явному действию: смена языка в
 * настройках или приход языка аккаунта после входа.
 */
export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(getLocale);

  const setLocale = useCallback((next: Locale) => {
    setLocaleProvider(() => next);
    document.documentElement.lang = next;
    storeLocale(next);
    setLocaleState(next);
  }, []);

  const value = useMemo(() => ({ locale, setLocale }), [locale, setLocale]);
  return (
    <LocaleContext.Provider value={value}>
      <Fragment key={locale}>{children}</Fragment>
    </LocaleContext.Provider>
  );
}

export function useLocale(): LocaleContextValue {
  return useContext(LocaleContext);
}
