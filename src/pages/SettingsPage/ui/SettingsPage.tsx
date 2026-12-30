import { ContentPreferencesSettings } from "@/features/content-preferences/ContentPreferences";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import {
  fetchSettings,
  patchSettings,
  type PatchSettingsInput,
} from "@/entities/settings";
import { EmailBind, refreshSessionProfile, useAuthSession } from "@/features/auth";
import { AvatarDialog } from "@/features/change-avatar";
import { ApiError } from "@/shared/api";
import { Button } from "@/shared/ui";
import "./SettingsPage.css";
import { tr } from "@/shared/i18n";
import {
  applyThemePreference,
  isThemePreference,
  useThemePreference,
  type ThemePreference,
} from "@/shared/theme";

const LANGUAGE_OPTIONS = [
  { value: "ru", label: "Русский" },
  { value: "en", label: "English" },
] as const;

function themeOptions(): ReadonlyArray<{ value: ThemePreference; label: string }> {
  return [
    { value: "system", label: tr("Как в системе", "System") },
    { value: "dark", label: tr("Тёмная", "Dark") },
    { value: "light", label: tr("Светлая", "Light") },
  ];
}

export function SettingsPage() {
  const { profile } = useAuthSession();
  const queryClient = useQueryClient();
  const [saveError, setSaveError] = useState<string | null>(null);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const theme = useThemePreference();

  const settingsQuery = useQuery({
    queryKey: ["settings"],
    queryFn: ({ signal }) => fetchSettings(signal),
  });

  const saveMutation = useMutation({
    mutationFn: (input: PatchSettingsInput) => patchSettings(input),
    // Тема меняется сразу, до ответа сервера; при ошибке — возврат к прежней.
    onMutate: (input) => {
      if (!input.theme) return { previousTheme: null };
      const previousTheme = theme;
      applyThemePreference(input.theme);
      return { previousTheme };
    },
    onSuccess: (data, input) => {
      setSaveError(null);
      queryClient.setQueryData(["settings"], data);
      if (input.isProfilePrivate !== undefined) {
        refreshSessionProfile();
        void queryClient.invalidateQueries({ queryKey: ["profile"] });
      }
    },
    onError: (error, _input, context) => {
      if (context?.previousTheme) applyThemePreference(context.previousTheme);
      setSaveError(messageFromError(error));
    },
  });

  const settings = settingsQuery.data ?? null;
  const languageLabel = settings
    ? (LANGUAGE_OPTIONS.find((option) => option.value === settings.language)?.label ??
      settings.language)
    : "";
  const knownLanguage = settings
    ? LANGUAGE_OPTIONS.some((option) => option.value === settings.language)
    : false;
  const themeLabel = themeOptions().find((option) => option.value === theme)?.label;
  const settingsFailed = settingsQuery.isError || (!settingsQuery.isLoading && !settings);

  return (
    <section className="settings-page screen" aria-busy={settingsQuery.isLoading}>
      <h1>{tr("Настройки", "Settings")}</h1>
      <ContentPreferencesSettings key={profile?.id} />

      {settingsQuery.isLoading ? (
        <p className="settings-page__muted">{tr("Загрузка…", "Loading…")}</p>
      ) : null}

      {settingsFailed ? (
        <>
          <p role="alert">
            {messageFromError(
              settingsQuery.error,
              tr("Не удалось загрузить настройки.", "Could not load settings."),
            )}
          </p>
          <Button
            type="button"
            variant="secondary"
            onClick={() => void settingsQuery.refetch()}
          >
            {tr("Повторить", "Retry")}
          </Button>
        </>
      ) : null}

      {settings ? (
        <ul className="settings-page__list">
          <li className="settings-page__row">
            <div className="settings-page__copy">
              <span className="settings-page__label">{tr("Аватарка", "Avatar")}</span>
              <span className="settings-page__hint">
                {tr(
                  "Своё фото вместо фото из Telegram",
                  "Your own photo instead of the Telegram one",
                )}
              </span>
            </div>
            <Button variant="secondary" onClick={() => setAvatarOpen(true)}>
              {tr("Изменить", "Change")}
            </Button>
          </li>
          <li className="settings-page__row">
            <div className="settings-page__copy">
              <span className="settings-page__label" id="settings-private-label">
                {tr("Приватный профиль", "Private profile")}
              </span>
              <span className="settings-page__hint">
                {tr(
                  "Профиль доступен только одобренным подписчикам. Опубликованные обзоры остаются публичными.",
                  "Only approved followers can see your profile. Published reviews stay public.",
                )}
              </span>
            </div>
            <button
              type="button"
              className="ui-switch"
              role="switch"
              aria-checked={settings.isProfilePrivate}
              aria-labelledby="settings-private-label"
              aria-busy={saveMutation.isPending}
              disabled={saveMutation.isPending}
              onClick={() =>
                saveMutation.mutate({ isProfilePrivate: !settings.isProfilePrivate })
              }
            >
              <span className="ui-switch__thumb" aria-hidden />
            </button>
          </li>
          <li className="settings-page__row">
            <div className="settings-page__copy">
              <span className="settings-page__label">{tr("Язык", "Language")}</span>
              <span className="settings-page__hint">
                {tr("Язык интерфейса", "Interface language")}
              </span>
            </div>
            <label className="settings-page__select">
              <span className="sr-only">{tr("Язык", "Language")}</span>
              <select
                value={settings.language}
                aria-label={tr("Язык", "Language")}
                aria-busy={saveMutation.isPending}
                disabled={saveMutation.isPending}
                onChange={(event) => {
                  saveMutation.mutate({ language: event.target.value });
                }}
              >
                {!knownLanguage ? (
                  <option value={settings.language}>{settings.language}</option>
                ) : null}
                {LANGUAGE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <span className="settings-page__select-face" aria-hidden>
                {languageLabel}
                <SelectCaret />
              </span>
            </label>
          </li>

          <li className="settings-page__row">
            <div className="settings-page__copy">
              <span className="settings-page__label">{tr("Тема", "Theme")}</span>
              <span className="settings-page__hint">
                {tr("Оформление интерфейса", "Interface appearance")}
              </span>
            </div>
            <label className="settings-page__select">
              <span className="sr-only">{tr("Тема", "Theme")}</span>
              <select
                value={theme}
                aria-label={tr("Тема", "Theme")}
                aria-busy={saveMutation.isPending}
                disabled={saveMutation.isPending}
                onChange={(event) => {
                  const next = event.target.value;
                  if (isThemePreference(next) && next !== theme) {
                    saveMutation.mutate({ theme: next });
                  }
                }}
              >
                {themeOptions().map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <span className="settings-page__select-face" aria-hidden>
                {themeLabel}
                <SelectCaret />
              </span>
            </label>
          </li>

          <li className="settings-page__row">
            <div className="settings-page__copy">
              <span className="settings-page__label" id="settings-mute-label">
                {tr("Присылать уведомление в чат", "Send notifications to the chat")}
              </span>
            </div>
            <button
              id="settings-mute"
              type="button"
              className="ui-switch"
              role="switch"
              aria-checked={settings.allowNotifications}
              aria-labelledby="settings-mute-label"
              aria-busy={saveMutation.isPending}
              disabled={saveMutation.isPending}
              onClick={() => {
                saveMutation.mutate({ allowNotifications: !settings.allowNotifications });
              }}
            >
              <span className="ui-switch__thumb" aria-hidden />
            </button>
          </li>
          <li className="settings-page__row">
            <div className="settings-page__copy">
              <span className="settings-page__label">review-hub ultimate</span>
              <span className="settings-page__hint">
                {tr("Подписка и её возможности", "The subscription and its perks")}
              </span>
            </div>
            <Button asChild variant="secondary">
              <Link to="/ultimate">{tr("Открыть", "Open")}</Link>
            </Button>
          </li>
        </ul>
      ) : null}

      <AvatarDialog
        open={avatarOpen}
        onOpenChange={setAvatarOpen}
        hasCustomAvatar={profile?.hasCustomAvatar}
      />

      <p className="settings-page__save-status" role="status">
        <span key={saveMutation.status}>
          {saveMutation.isPending
            ? tr("Сохранение…", "Saving…")
            : saveMutation.isSuccess && !saveError
              ? tr("Изменения сохранены.", "Changes saved.")
              : ""}
        </span>
      </p>

      {saveError ? (
        <p className="settings-page__error" role="alert">
          {saveError}
        </p>
      ) : null}

      {settingsQuery.isLoading ? null : <EmailBind email={profile?.email} />}
    </section>
  );
}

function SelectCaret() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden focusable="false">
      <path
        d="M3 4.5 6 8l3-3.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function messageFromError(
  error: unknown,
  fallback = tr("Не удалось сохранить настройки.", "Could not save settings."),
): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}
