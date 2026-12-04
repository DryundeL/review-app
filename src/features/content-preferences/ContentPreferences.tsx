import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  fetchContentPreferences,
  fetchReviewTypes,
  reviewTypeLabel,
  saveContentPreferences,
  type ContentPreferences,
  type ReviewType,
} from "@/entities/settings";
import {
  updateSessionOnboarding,
  refreshSessionProfile,
  useAuthSession,
} from "@/features/auth";
import { ApiError } from "@/shared/api";
import { getAccessToken } from "@/shared/api/session";
import { AppImage, Button, Modal } from "@/shared/ui";
import "./ContentPreferences.css";
import { tr } from "@/shared/i18n";

const DISMISSED_KEY = "rh-onboarding-dismissed";
const UUID_LIKE = /^[0-9a-f-]{1,64}$/i;

/**
 * Закрытие опроса без сохранения — локальное действие (сервер продолжит отдавать
 * needsOnboarding: true). Запоминаем его на сессию вкладки, чтобы опрос не
 * всплывал при каждом переходе/ремаунте; после перезапуска приложения покажем снова.
 */
function readDismissed(): string[] {
  try {
    if (typeof sessionStorage === "undefined") return [];
    const data: unknown = JSON.parse(sessionStorage.getItem(DISMISSED_KEY) ?? "[]");
    return Array.isArray(data)
      ? data.filter((id): id is string => typeof id === "string" && UUID_LIKE.test(id))
      : [];
  } catch {
    return [];
  }
}

let dismissedAccounts: Set<string> | null = null;

function isDismissed(accountId: string): boolean {
  dismissedAccounts ??= new Set(readDismissed());
  return dismissedAccounts.has(accountId);
}

function markDismissed(accountId: string): void {
  dismissedAccounts ??= new Set(readDismissed());
  dismissedAccounts.add(accountId);
  try {
    sessionStorage.setItem(
      DISMISSED_KEY,
      JSON.stringify([...dismissedAccounts].slice(-20)),
    );
  } catch {
    // Остаётся в памяти вкладки.
  }
}

export function ContentPreferencesOnboarding() {
  const { phase, profile, hasToken, retryMiniAppLogin } = useAuthSession();
  const [, rerender] = useReducer((value: number) => value + 1, 0);
  if (phase === "failed" && hasToken)
    return (
      <section className="content-preferences screen">
        <p role="alert">
          {tr(
            "Не удалось загрузить ваш профиль и проверить предпочтения.",
            "Could not load your profile and check your preferences.",
          )}
        </p>
        <Button onClick={retryMiniAppLogin}>{tr("Повторить", "Retry")}</Button>
      </section>
    );
  if (
    phase !== "authenticated" ||
    !profile ||
    profile.needsOnboarding !== true ||
    isDismissed(profile.id)
  )
    return null;
  const accountId = profile.id;
  return (
    <PreferencesDialog
      key={accountId}
      accountId={accountId}
      onboarding
      onClose={() => {
        markDismissed(accountId);
        rerender();
      }}
    />
  );
}

export function ContentPreferencesSettings() {
  const { phase, profile } = useAuthSession();
  const [editing, setEditing] = useState(false);
  if (phase !== "authenticated" || !profile) return null;
  return (
    <section className="content-preferences">
      <h2>{tr("Предпочтения контента", "Content preferences")}</h2>
      <p>
        {tr("Выберите любимые типы контента.", "Choose your favorite content types.")}
      </p>
      <Button variant="secondary" onClick={() => setEditing(true)}>
        {tr("Изменить предпочтения", "Change preferences")}
      </Button>
      {editing && (
        <PreferencesDialog
          key={profile.id}
          accountId={profile.id}
          onClose={() => setEditing(false)}
        />
      )}
    </section>
  );
}

function PreferencesDialog({
  accountId,
  onboarding = false,
  onClose,
}: {
  accountId: string;
  onboarding?: boolean;
  onClose?: () => void;
}) {
  const queryClient = useQueryClient();
  const [token] = useState(getAccessToken);
  const [dismissed, setDismissed] = useState(false);
  const [items, setItems] = useState<ReviewType[] | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [uncertain, setUncertain] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const saving = useRef(false);
  const mounted = useRef(false);

  const current = useCallback(
    (signal: AbortSignal) => !signal.aborted && getAccessToken() === token,
    [token],
  );
  function apply(data: ContentPreferences) {
    queryClient.setQueryData(["content-preferences", accountId], data);
    updateSessionOnboarding(accountId, token, data.needsOnboarding);
  }

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      controller.current?.abort();
    };
  }, []);

  useEffect(() => {
    const request = new AbortController();
    controller.current = request;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [types, saved] = await Promise.all([
          fetchReviewTypes(request.signal),
          onboarding ? Promise.resolve(null) : fetchContentPreferences(request.signal),
        ]);
        if (!current(request.signal)) return;
        setItems(types);
        if (saved) {
          queryClient.setQueryData(["content-preferences", accountId], saved);
          const active = saved.types.filter((code) =>
            types.some((item) => item.code === code),
          );
          setSelected(active);
          if (active.length !== saved.types.length)
            setNotice(
              tr(
                "Некоторые прежние типы больше недоступны и исключены из выбора.",
                "Some previously selected types are no longer available and were removed.",
              ),
            );
        }
      } catch (caught) {
        if (current(request.signal))
          setError(
            caught instanceof ApiError
              ? caught.message
              : tr("Не удалось загрузить предпочтения.", "Could not load preferences."),
          );
      } finally {
        if (current(request.signal)) setLoading(false);
      }
    }
    void load();
    return () => request.abort();
  }, [retry, accountId, onboarding, queryClient, current]);

  async function save() {
    if (saving.current || loading || !items?.length || !selected.length) return;
    saving.current = true;
    setBusy(true);
    setError(null);
    const request = new AbortController();
    controller.current = request;
    try {
      // После неизвестного результата PUT сначала сверяем серверное состояние.
      if (uncertain) {
        const saved = await fetchContentPreferences(request.signal);
        if (!current(request.signal)) return;
        apply(saved);
        setUncertain(false);
        setNotice(
          tr(
            "Состояние сервера проверено. Черновик сохранён; нажмите «Сохранить», чтобы применить его.",
            "Server state checked. Your selection is kept; press “Save” to apply it.",
          ),
        );
        return;
      }
      const data = await saveContentPreferences(selected, request.signal);
      if (!current(request.signal)) return;
      apply(data);
      if (!data.needsOnboarding) {
        setDismissed(true);
        onClose?.();
      }
    } catch (caught) {
      if (!current(request.signal)) return;
      setError(
        caught instanceof ApiError
          ? caught.message
          : tr("Не удалось сохранить выбор.", "Could not save your selection."),
      );
      if (
        caught instanceof ApiError &&
        caught.status === 422 &&
        caught.code === "VALIDATION_ERROR"
      ) {
        try {
          const types = await fetchReviewTypes(request.signal);
          if (!current(request.signal)) return;
          setItems(types);
          setSelected((old) =>
            old.filter((code) => types.some((item) => item.code === code)),
          );
          setNotice(
            tr(
              "Список типов обновлён. Проверьте выбор и сохраните снова.",
              "The list of types was updated. Check your selection and save again.",
            ),
          );
        } catch {
          /* Ошибка сохранения и черновик остаются видимыми. */
        }
      } else if (caught instanceof ApiError && caught.status === 404) {
        refreshSessionProfile();
      } else if (
        !(caught instanceof ApiError) ||
        caught.status === 0 ||
        caught.status >= 500
      ) {
        setUncertain(true);
      }
    } finally {
      saving.current = false;
      if (mounted.current && current(request.signal)) setBusy(false);
    }
  }

  return (
    <Modal
      open={!dismissed}
      title={tr("Что вам нравится?", "What do you like?")}
      onOpenChange={(open) => {
        if (!open && !saving.current) {
          controller.current?.abort();
          setDismissed(true);
          onClose?.();
        }
      }}
    >
      <div className="content-preferences" aria-busy={loading || busy}>
        <p>
          {items && items.length > 32
            ? tr("Выберите от 1 до 32 типов контента.", "Choose 1 to 32 content types.")
            : tr(
                "Выберите один или несколько типов контента.",
                "Choose one or more content types.",
              )}{" "}
          {tr(
            "Выбор можно изменить в настройках.",
            "You can change this later in settings.",
          )}
        </p>
        {loading ? <p role="status">{tr("Загрузка…", "Loading…")}</p> : null}
        {error ? <p role="alert">{error}</p> : null}
        {notice ? <p role="status">{notice}</p> : null}
        {!loading && !items ? (
          <Button onClick={() => setRetry((value) => value + 1)}>
            {tr("Повторить", "Retry")}
          </Button>
        ) : null}
        {!loading && items?.length === 0 ? (
          <>
            <p role="status">
              {tr(
                "Типы контента временно недоступны.",
                "Content types are temporarily unavailable.",
              )}
            </p>
            <Button onClick={() => setRetry((value) => value + 1)}>
              {tr("Повторить", "Retry")}
            </Button>
          </>
        ) : null}
        {items?.length ? (
          <>
            <fieldset disabled={loading || busy} className="content-preferences__choices">
              <legend className="sr-only">
                {tr("Любимые типы контента", "Favorite content types")}
              </legend>
              {items.map((item) => (
                <label key={item.code} className="content-preferences__choice">
                  <input
                    type="checkbox"
                    checked={selected.includes(item.code)}
                    disabled={!selected.includes(item.code) && selected.length >= 32}
                    onChange={(event) =>
                      setSelected((old) =>
                        event.target.checked
                          ? [...old, item.code]
                          : old.filter((code) => code !== item.code),
                      )
                    }
                  />
                  {item.imageUrl ? (
                    <AppImage
                      className="content-preferences__image"
                      src={item.imageUrl}
                      alt=""
                      width={64}
                      height={64}
                      loading="lazy"
                    />
                  ) : null}
                  <span>{reviewTypeLabel(item)}</span>
                </label>
              ))}
            </fieldset>
            <Button
              disabled={loading || busy || selected.length === 0}
              onClick={() => void save()}
            >
              {busy
                ? tr("Сохранение…", "Saving…")
                : uncertain
                  ? tr("Проверить сохранение", "Check save")
                  : tr("Сохранить", "Save")}
            </Button>
          </>
        ) : null}
      </div>
    </Modal>
  );
}
