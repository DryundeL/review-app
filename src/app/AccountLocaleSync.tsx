import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchSettings } from "@/entities/settings";
import { useAuthSession } from "@/features/auth";
import { localeFromLanguageCode } from "@/shared/i18n";
import { useLocale } from "@/shared/i18n/LocaleProvider";

/**
 * Язык из настроек аккаунта важнее языка браузера/Telegram. Тот же ключ
 * ["settings"], что и у страницы настроек: после PATCH она кладёт ответ в кэш,
 * и интерфейс переключается сразу.
 *
 * Системные тексты API (справочники, уведомления) зависят от языка, а ключи
 * запросов — нет, поэтому после смены языка кэш помечается устаревшим.
 */
export function AccountLocaleSync() {
  const { phase } = useAuthSession();
  const { locale, setLocale } = useLocale();
  const queryClient = useQueryClient();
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
    if (!preferred || preferred === locale) return;
    setLocale(preferred);
    void queryClient.invalidateQueries();
  }, [preferred, locale, setLocale, queryClient]);

  return null;
}
