import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  isMixedType,
  entriesFromLayout,
  fetchResult,
  publishList,
  resultPublishIssues,
  saveResult,
  useResultQuery,
  useOwnerSnapshot,
  type Layout,
  type Result,
  type Visibility,
} from "@/entities/list";
import { currentAccountId, useAuthSession } from "@/features/auth";
import { ConflictDialog, ListAutosave, useListAutosave } from "@/features/list-autosave";
import { ownerActionMessage } from "@/features/manage-list";
import { ApiError } from "@/shared/api";
import { confirmLeave, usePageMeta, useUnsavedChangesGuard } from "@/shared/hooks";
import { Button, Input } from "@/shared/ui";
import {
  LIMITS,
  rebaseDraft,
  toDraft,
  toResultInput,
  type ResultDraft,
} from "../model/resultDraft";
import { LayoutEditor } from "@/features/arrange-list";
import "./ListResultEditorPage.css";
import { tr } from "@/shared/i18n";

function publishIssuesText(): string {
  return tr(
    "Нужно название и хотя бы один разложенный элемент",
    "A title and at least one placed item are required",
  );
}
function staleLayoutText(): string {
  return tr(
    "Раскладка устарела, обновите страницу",
    "The arrangement is outdated, refresh the page",
  );
}

function toApiError(error: unknown): ApiError {
  return error instanceof ApiError
    ? error
    : new ApiError(
        0,
        "UNKNOWN",
        tr(
          "Не удалось выполнить действие. Попробуйте ещё раз.",
          "Could not complete the action. Please try again.",
        ),
      );
}

const accountChangedError = () =>
  new ApiError(
    0,
    "ACCOUNT_CHANGED",
    tr(
      "Войдите в аккаунт автора, чтобы сохранить изменения.",
      "Sign in to the author's account to save changes.",
    ),
  );

const isRevisionConflict = (error: ApiError) =>
  error.status === 409 && error.code === "REVISION_CONFLICT";

const isStaleLayout = (error: ApiError | null) =>
  error?.status === 422 && Boolean(error.details?.field?.startsWith("entries"));

export function ListResultEditorPage() {
  const { resultId } = useParams();
  const { profile } = useAuthSession();
  const query = useResultQuery(resultId, profile?.id ?? null);
  const result = query.data;

  const pageMeta = useMemo(
    () => ({
      path: `/list-results/${resultId ?? ""}/edit`,
      title: tr("Редактор топа", "Top editor"),
      noindex: true,
    }),
    [resultId],
  );
  usePageMeta(pageMeta);

  // Последний ответ автору: редактор не размонтируется на перезапросе и повторном входе.
  const owned = useOwnerSnapshot(result, profile?.id ?? null);
  if (owned) {
    // Смена статуса (публикация, снятие) меняет режим: автосохранение или «Сохранить».
    return <ResultEditor key={`${owned.id}:${owned.status}`} result={owned} />;
  }

  // Кешированный гостевой ответ без полей автора: ждём перезапрос с входом.
  const waiting = query.isLoading || (result && query.isFetching);
  if (waiting) {
    return (
      <section className="result-editor screen" aria-busy="true">
        <p className="muted">{tr("Загрузка…", "Loading…")}</p>
      </section>
    );
  }
  const notFound =
    Boolean(result) || (query.error instanceof ApiError && query.error.status === 404);
  return (
    <section className="result-editor screen">
      <h1>
        {notFound
          ? tr("Не найдено", "Not found")
          : tr("Ошибка загрузки", "Loading error")}
      </h1>
      <Link to="/my-lists">
        {tr("К моим топам и шаблонам", "Back to my tops and templates")}
      </Link>
    </section>
  );
}

function ResultEditor({ result }: { result: Result }) {
  const id = result.id;
  const auto = result.status === "draft";
  const queryKey = useMemo(() => ["list-result", id], [id]);
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const [session] = useState(
    () =>
      new ListAutosave<ResultDraft, Result>(
        result,
        toDraft,
        async (revision, draft) => {
          // Сессия сменилась (выход, другой аккаунт): чужими учётными данными не сохраняем.
          if (currentAccountId() !== result.author.id) throw accountChangedError();
          const saved = await saveResult(id, toResultInput(draft, result, revision));
          queryClient.setQueryData(queryKey, saved);
          return saved;
        },
        { auto, rebase: rebaseDraft },
      ),
  );
  useEffect(
    () => () => {
      session.dispose();
      void queryClient.invalidateQueries({ queryKey: ["lists"] });
    },
    [session, queryClient],
  );

  const { draft, saved, dirty, saving, conflict, error } = useListAutosave(session);
  // Черновик досохраняется при уходе (dispose); удержать стоит только то, что не сохранится.
  useUnsavedChangesGuard(auto ? conflict || error !== null : dirty || saving);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [visibility, setVisibility] = useState<Visibility>(result.visibility ?? "public");
  const [actionConflict, setActionConflict] = useState(false);
  const [conflictHidden, setConflictHidden] = useState(false);
  const [conflictBusy, setConflictBusy] = useState(false);
  const [conflictError, setConflictError] = useState<string | null>(null);

  const update = useCallback(
    (patch: Partial<ResultDraft>) => {
      setNotice(null);
      setActionError(null);
      session.change(patch);
    },
    [session],
  );
  const changeLayout = useCallback((layout: Layout) => update({ layout }), [update]);

  /** false — сохранение не удалось; причина уже в состоянии сессии. */
  async function flushSafely(): Promise<boolean> {
    try {
      await session.flush();
      return true;
    } catch {
      return false;
    }
  }

  function checkReadiness(): boolean {
    const { title, layout } = session.snapshot().draft;
    if (
      resultPublishIssues(title, entriesFromLayout(layout, result.tiers)).length === 0
    ) {
      return true;
    }
    setNotice(publishIssuesText());
    return false;
  }

  function handleActionError(cause: unknown, action: "publish" | "other") {
    const apiError = toApiError(cause);
    if (isRevisionConflict(apiError)) {
      setActionConflict(true);
      setConflictHidden(false);
      return;
    }
    setActionError(apiError);
    if (action === "publish" && apiError.status === 403) {
      setNotice(tr("Шаблон скрыт модератором", "The template is hidden by a moderator"));
    } else if (isStaleLayout(apiError)) {
      setNotice(staleLayoutText());
    } else {
      setNotice(ownerActionMessage(apiError, action));
    }
  }

  async function publish() {
    setNotice(null);
    setActionError(null);
    setBusy(true);
    try {
      if (!(await flushSafely())) return;
      if (!checkReadiness()) return;
      const revision = session.snapshot().saved.revision;
      if (revision === undefined) {
        throw new ApiError(
          0,
          "NO_REVISION",
          tr("Обновите страницу.", "Refresh the page."),
        );
      }
      const published = await publishList("results", id, revision, visibility);
      queryClient.setQueryData(queryKey, published);
      navigate(`/list-results/${id}`);
      void queryClient.invalidateQueries({ queryKey: ["lists"] });
    } catch (cause) {
      handleActionError(cause, "publish");
    } finally {
      setBusy(false);
    }
  }

  async function savePublished() {
    setNotice(null);
    setActionError(null);
    // Опубликованный топ должен остаться пригодным к публикации.
    if (!checkReadiness()) return;
    await flushSafely();
  }

  async function resolveConflict(mode: "reload" | "overwrite") {
    setConflictBusy(true);
    setConflictError(null);
    try {
      const fresh = await fetchResult(id);
      setActionConflict(false);
      setConflictHidden(false);
      setSelectedId(null);
      setNotice(null);
      setActionError(null);
      if (mode === "reload") {
        session.reload(fresh);
        queryClient.setQueryData(queryKey, fresh);
      } else {
        await session.overwrite(fresh).catch(() => {});
      }
    } catch (cause) {
      setConflictError(toApiError(cause).message);
    } finally {
      setConflictBusy(false);
    }
  }

  async function reloadStale() {
    setConflictBusy(true);
    try {
      const fresh = await fetchResult(id);
      setSelectedId(null);
      setNotice(null);
      setActionError(null);
      session.reload(fresh);
      queryClient.setQueryData(queryKey, fresh);
    } catch (cause) {
      setNotice(toApiError(cause).message);
    } finally {
      setConflictBusy(false);
    }
  }

  async function leave() {
    if (auto) await flushSafely();
    if (!confirmLeave(session.snapshot().dirty)) return;
    navigate(`/list-results/${id}`);
  }

  const hasConflict = conflict || actionConflict;
  const stale = isStaleLayout(error) || isStaleLayout(actionError);
  const statusText = hasConflict
    ? tr("Конфликт версий", "Version conflict")
    : saving
      ? tr("Сохранение…", "Saving…")
      : stale
        ? staleLayoutText()
        : error && !isRevisionConflict(error)
          ? `${tr("Не сохранено", "Not saved")}: ${error.message}`
          : dirty
            ? tr("Есть несохранённые изменения", "Unsaved changes")
            : tr("Сохранено", "Saved");
  const disabled = busy || conflictBusy;
  const titleInvalid = error?.status === 422 && error.details?.field === "title";

  return (
    <section className="result-editor screen">
      <header className="result-editor__header">
        <h1 className="result-editor__title">{tr("Редактор топа", "Top editor")}</h1>
        <Button variant="ghost" disabled={disabled} onClick={() => void leave()}>
          {auto ? tr("Готово", "Done") : tr("Назад", "Back")}
        </Button>
      </header>
      <p className="muted">
        {tr("Шаблон", "Template")}: {saved.template.title}
      </p>

      <div className="result-editor__status" role="status" aria-live="polite">
        <span className={error || hasConflict ? "result-editor__status--error" : "muted"}>
          {statusText}
        </span>
        {hasConflict && conflictHidden ? (
          <Button variant="ghost" onClick={() => setConflictHidden(false)}>
            {tr("Решить", "Resolve")}
          </Button>
        ) : null}
        {stale ? (
          <Button
            variant="ghost"
            disabled={conflictBusy}
            onClick={() => void reloadStale()}
          >
            {tr("Обновить", "Refresh")}
          </Button>
        ) : null}
      </div>

      <fieldset className="result-editor__form" disabled={disabled}>
        <label className="result-editor__field">
          {tr("Название", "Title")}
          <Input
            aria-invalid={titleInvalid ? true : undefined}
            maxLength={LIMITS.title}
            value={draft.title}
            onChange={(event) => update({ title: event.target.value })}
          />
        </label>
        <label className="result-editor__field">
          {tr("Описание", "Description")}
          <textarea
            className="result-editor__textarea"
            maxLength={LIMITS.description}
            rows={3}
            value={draft.description}
            onChange={(event) => update({ description: event.target.value })}
          />
        </label>

        <LayoutEditor
          format={saved.format}
          tiers={saved.tiers}
          items={saved.items}
          layout={draft.layout}
          selectedId={selectedId}
          onSelect={setSelectedId}
          onChange={changeLayout}
          disabled={disabled}
          showItemTypes={isMixedType(saved.typeCode)}
        />
      </fieldset>

      {notice ? (
        <p className="result-editor__error" role="alert">
          {notice}
        </p>
      ) : null}

      <footer className="result-editor__footer">
        {auto ? (
          <>
            <fieldset className="result-editor__formats" disabled={disabled}>
              <legend>{tr("Кто увидит", "Who can see it")}</legend>
              <label className="result-editor__radio">
                <input
                  type="radio"
                  name="result-visibility"
                  checked={visibility === "public"}
                  onChange={() => setVisibility("public")}
                />
                {tr("Всем", "Everyone")}
              </label>
              <label className="result-editor__radio">
                <input
                  type="radio"
                  name="result-visibility"
                  checked={visibility === "unlisted"}
                  onChange={() => setVisibility("unlisted")}
                />
                {tr("По ссылке", "Link only")}
              </label>
            </fieldset>
            <Button disabled={disabled || hasConflict} onClick={() => void publish()}>
              {busy ? tr("Публикуем…", "Publishing…") : tr("Опубликовать", "Publish")}
            </Button>
          </>
        ) : (
          <Button
            disabled={!dirty || saving || disabled || hasConflict}
            onClick={() => void savePublished()}
          >
            {saving ? tr("Сохранение…", "Saving…") : tr("Сохранить", "Save")}
          </Button>
        )}
      </footer>

      <ConflictDialog
        title={tr("Топ изменился", "This top has changed")}
        errorCode={error?.code}
        open={hasConflict && !conflictHidden}
        onOpenChange={(open) => setConflictHidden(!open)}
        busy={conflictBusy}
        error={
          conflictError ??
          (conflict && error && !isRevisionConflict(error) ? error.message : null)
        }
        onReload={() => void resolveConflict("reload")}
        onOverwrite={() => void resolveConflict("overwrite")}
      />
    </section>
  );
}
