import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  fetchNotificationSettings,
  fetchSettings,
  patchNotificationSettings,
  patchSettings,
} from "@/entities/settings";
import { tr } from "@/shared/i18n";
import { Button, Modal } from "@/shared/ui";
import { errorMessage } from "../model/errorMessage";
import { groupPreferences } from "../model/preferenceGroups";

type NotificationPreferencesProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function NotificationPreferences({
  open,
  onOpenChange,
}: NotificationPreferencesProps) {
  const queryClient = useQueryClient();
  const prefsQuery = useQuery({
    queryKey: ["notification-settings"],
    queryFn: ({ signal }) => fetchNotificationSettings(signal),
    enabled: open,
  });
  const settingsQuery = useQuery({
    queryKey: ["settings"],
    queryFn: ({ signal }) => fetchSettings(signal),
    enabled: open,
  });
  const prefsMutation = useMutation({
    mutationFn: (input: { name: string; enabled: boolean }) =>
      patchNotificationSettings({ items: [input] }),
    onSuccess: (data) => queryClient.setQueryData(["notification-settings"], data),
  });
  const botMutation = useMutation({
    mutationFn: (allowNotifications: boolean) => patchSettings({ allowNotifications }),
    onSuccess: (data) => queryClient.setQueryData(["settings"], data),
  });

  const settings = settingsQuery.data;
  const loadError = prefsQuery.error ?? settingsQuery.error;
  const saveError = prefsMutation.error ?? botMutation.error;

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={tr("Настройки уведомлений", "Notification settings")}
      className="notifications-page__prefs-modal"
    >
      {settings ? (
        <ul className="notifications-page__prefs-list">
          <PreferenceRow
            id="notif-bot"
            title={tr("Сообщения от бота", "Bot messages")}
            text={tr(
              "В приложении уведомления останутся",
              "Notifications will stay in the app",
            )}
            enabled={settings.allowNotifications}
            busy={botMutation.isPending}
            disabled={botMutation.isPending}
            onToggle={() => botMutation.mutate(!settings.allowNotifications)}
          />
        </ul>
      ) : null}

      {prefsQuery.isLoading ? (
        <p className="notifications-page__muted" aria-busy="true">
          {tr("Загрузка…", "Loading…")}
        </p>
      ) : null}

      {loadError ? (
        <div className="notifications-page__prefs-error" role="alert">
          <p>
            {errorMessage(
              loadError,
              tr("Не удалось загрузить настройки.", "Could not load settings."),
            )}
          </p>
          <Button
            variant="secondary"
            onClick={() => {
              if (prefsQuery.isError) void prefsQuery.refetch();
              if (settingsQuery.isError) void settingsQuery.refetch();
            }}
          >
            {tr("Повторить", "Retry")}
          </Button>
        </div>
      ) : null}

      {prefsQuery.data?.items.length === 0 ? (
        <p className="notifications-page__muted" role="status">
          {tr("Нет доступных типов уведомлений.", "No notification types available.")}
        </p>
      ) : null}

      {groupPreferences(prefsQuery.data?.items ?? []).map((group) => (
        <section key={group.key} aria-labelledby={`notif-group-${group.key}`}>
          <h3 className="notifications-page__prefs-group" id={`notif-group-${group.key}`}>
            {group.title}
          </h3>
          <ul className="notifications-page__prefs-list">
            {group.items.map((item) => (
              <PreferenceRow
                key={item.name}
                id={`notif-pref-${item.name}`}
                title={item.title}
                text={item.text}
                enabled={item.enabled}
                busy={
                  prefsMutation.isPending && prefsMutation.variables.name === item.name
                }
                disabled={prefsMutation.isPending}
                onToggle={() =>
                  prefsMutation.mutate({ name: item.name, enabled: !item.enabled })
                }
              />
            ))}
          </ul>
        </section>
      ))}

      {saveError ? (
        <p className="notifications-page__error" role="alert">
          {errorMessage(
            saveError,
            tr("Не удалось сохранить настройки.", "Could not save settings."),
          )}
        </p>
      ) : null}
    </Modal>
  );
}

type PreferenceRowProps = {
  id: string;
  title: string;
  text: string;
  enabled: boolean;
  busy: boolean;
  disabled: boolean;
  onToggle: () => void;
};

function PreferenceRow({
  id,
  title,
  text,
  enabled,
  busy,
  disabled,
  onToggle,
}: PreferenceRowProps) {
  return (
    <li className="notifications-page__prefs-row">
      <div className="notifications-page__prefs-copy">
        <span className="notifications-page__prefs-label" id={`${id}-label`}>
          {title}
        </span>
        <span className="notifications-page__prefs-hint" id={`${id}-hint`}>
          {text}
        </span>
      </div>
      <button
        id={id}
        type="button"
        className="ui-switch"
        role="switch"
        aria-checked={enabled}
        aria-labelledby={`${id}-label`}
        aria-describedby={`${id}-hint`}
        aria-busy={busy}
        disabled={disabled}
        onClick={onToggle}
      >
        <span className="ui-switch__thumb" aria-hidden />
      </button>
    </li>
  );
}
