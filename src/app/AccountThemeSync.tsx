import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { fetchSettings } from "@/entities/settings";
import { useAuthSession } from "@/features/auth";
import { applyThemePreference } from "@/shared/theme";

/**
 * Тема из настроек аккаунта важнее темы, сохранённой на устройстве: так выбор
 * переживает очистку кэша и вход с другого устройства. Тот же ключ
 * ["settings"], что у AccountLocaleSync и страницы настроек — запрос один.
 *
 * Применяется только при смене значения в аккаунте, а не при каждом рендере:
 * иначе ответ сервера откатывал бы тему, уже выбранную локально до PATCH.
 */
export function AccountThemeSync() {
  const { phase } = useAuthSession();
  const authenticated = phase === "authenticated";
  const settingsQuery = useQuery({
    queryKey: ["settings"],
    queryFn: ({ signal }) => fetchSettings(signal),
    enabled: authenticated,
    staleTime: 5 * 60_000,
  });
  const accountTheme = authenticated ? settingsQuery.data?.theme : undefined;

  useEffect(() => {
    if (accountTheme) applyThemePreference(accountTheme);
  }, [accountTheme]);

  return null;
}
