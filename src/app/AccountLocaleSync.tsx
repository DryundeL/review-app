import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { fetchSettings } from "@/entities/settings";
import { useAuthSession } from "@/features/auth";
import { localeFromLanguageCode } from "@/shared/i18n";
import { useLocale } from "@/shared/i18n/LocaleProvider";

/**
 * Язык из настроек аккаунта важнее языка браузера/Telegram. Тот же ключ
 * ["settings"], что и у страницы настроек: после PATCH она кладёт ответ в кэш,
 * и интерфейс переключается сразу.
 */
export function AccountLocaleSync() {
  const { phase } = useAuthSession();
  const { locale, setLocale } = useLocale();
  const authenticated = phase === "authenticated";
  const settingsQuery = useQuery({
    queryKey: ["settings"],
    queryFn: ({ signal }) => fetchSettings(signal),
    enabled: authenticated,
    staleTime: 5 * 60_000,
  });
  const preferred = authenticated
    ? localeFromLanguageCode(settingsQuery.data?.language)
    : null;

  useEffect(() => {
    if (preferred && preferred !== locale) setLocale(preferred);
  }, [preferred, locale, setLocale]);

  return null;
}
