import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  createReview,
  getReviewDraft,
  getMediaObject,
  listMediaObjects,
  listMyReviews,
  mediaMetaLine,
  publishReview,
  updateReview,
  type MediaObjectSummary,
  type ReviewEditorData,
} from "@/entities/review";
import { fetchUltimate, reviewBodyLimit, ULTIMATE_QUERY_KEY } from "@/entities/ultimate";
import { AddTitleDialog, AddTitleLine } from "@/features/add-title";
import { useAuthSession } from "@/features/auth";
import { DraftSession, toCreatePayload } from "@/features/create-review";
import { ApiError, profanityMessage } from "@/shared/api";
import { useDebouncedValue } from "@/shared/hooks";
import { Button, Input, MediaPoster } from "@/shared/ui";
import { ReviewEditor } from "@/widgets/ReviewEditor";
import "./CreateReviewPage.css";
import { tr } from "@/shared/i18n";
import { mediaObjectKey, type MediaObjectRef } from "@/shared/lib/mediaObject";
import {
  MAX_REVIEW_PHOTOS,
  MAX_ULTIMATE_REVIEW_BODY,
  reviewBodyText,
  unicodeLength,
} from "@/shared/lib/reviewBody";
import { isMediaType } from "@/shared/types";
import { libraryEntryQueryKey } from "@/features/track-library";

export function CreateReviewPage() {
  const { reviewId } = useParams();
  const [params] = useSearchParams();
  const mediaType = params.get("mediaObjectType") ?? "";
  const mediaId = params.get("mediaObjectId") ?? "";
  // Неполная или чужая пара в URL — как будто произведение не передано: id без типа не адресует.
  const mediaRef =
    isMediaType(mediaType) && mediaId ? { type: mediaType, id: mediaId } : null;
  return (
    <ReviewSelection
      key={`${reviewId ?? ""}:${mediaRef ? mediaObjectKey(mediaRef) : ""}`}
      reviewId={reviewId}
      mediaRef={mediaRef}
    />
  );
}

function ReviewSelection({
  reviewId,
  mediaRef,
}: {
  reviewId?: string;
  mediaRef: MediaObjectRef | null;
}) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<MediaObjectSummary | null>(null);
  const [loaded, setLoaded] = useState<{
    media: MediaObjectSummary;
    draft: ReviewEditorData | null;
  } | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const [addingTitle, setAddingTitle] = useState(false);
  const debounced = useDebouncedValue(query.trim(), 300);
  const refType = mediaRef?.type;
  const refId = mediaRef?.id;
  const catalog = useQuery({
    queryKey: ["media-objects", debounced],
    queryFn: ({ signal }) => listMediaObjects({ q: debounced, limit: 20 }, signal),
    enabled: !selected && !mediaRef && !reviewId,
    retry: false,
  });
  useEffect(() => {
    if (!selected && !refId && !reviewId) return;
    const controller = new AbortController();
    const signal = controller.signal;
    setLoaded(null);
    setError(null);
    void (async () => {
      let media = selected;
      if (!media) {
        let ref = refType && refId ? { type: refType, id: refId } : null;
        if (!ref && reviewId) {
          const mine = await listMyReviews(50, signal);
          ref = mine.items.find((item) => item.id === reviewId)?.mediaObject ?? null;
        }
        if (!ref)
          throw new Error(
            tr(
              "Откройте редактор из списка «Мои обзоры».",
              "Open the editor from the “My reviews” list.",
            ),
          );
        media = await getMediaObject(ref.type, ref.id, signal);
      }
      let draft: ReviewEditorData | null = null;
      try {
        draft = await getReviewDraft(media.type, media.id, signal);
      } catch (error) {
        if (!(error instanceof ApiError && error.status === 404)) throw error;
      }
      if (reviewId && draft?.id !== reviewId)
        throw new Error(tr("Обзор не найден.", "Review not found."));
      if (!signal.aborted) setLoaded({ media, draft });
    })().catch((error: unknown) => {
      if (!signal.aborted) setError(error);
    });
    return () => controller.abort();
  }, [selected, refType, refId, reviewId, attempt]);

  if (loaded)
    return (
      <ReviewForm
        key={`${mediaObjectKey(loaded.media)}:${attempt}`}
        media={loaded.media}
        initial={loaded.draft}
        reload={() => setAttempt((value) => value + 1)}
      />
    );
  return (
    <section className="create-review screen">
      <h1>
        {reviewId
          ? tr("Редактировать обзор", "Edit review")
          : tr("Новый обзор", "New review")}
      </h1>
      {error ? (
        <div role="alert">
          <p>{message(error)}</p>
          <Button onClick={() => setAttempt((value) => value + 1)}>
            {tr("Повторить", "Retry")}
          </Button>
        </div>
      ) : selected || mediaRef || reviewId ? (
        <p role="status">{tr("Загрузка рабочей версии…", "Loading the working copy…")}</p>
      ) : (
        <>
          <label className="create-review__field">
            {tr("Произведение", "Title")}
            <Input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={tr("Поиск в каталоге", "Search the catalog")}
            />
          </label>
          {catalog.isFetching || query.trim() !== debounced ? (
            <p role="status">{tr("Поиск…", "Searching…")}</p>
          ) : null}
          {catalog.isError ? (
            <div role="alert">
              <p>{tr("Каталог недоступен.", "The catalog is unavailable.")}</p>
              <Button onClick={() => void catalog.refetch()}>
                {tr("Повторить", "Retry")}
              </Button>
            </div>
          ) : null}
          {catalog.data?.length === 0 ? (
            <p>{tr("Ничего не найдено.", "Nothing found.")}</p>
          ) : null}
          <ul className="create-review__media">
            {catalog.data?.map((media) => (
              <li key={mediaObjectKey(media)}>
                <button
                  type="button"
                  className="create-review__media-item"
                  onClick={() => setSelected(media)}
                >
                  <span className="create-review__media-title">{media.title}</span>
                  <span className="create-review__media-meta">
                    {mediaMetaLine(media)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {catalog.data ? <AddTitleLine onOpen={() => setAddingTitle(true)} /> : null}
          <AddTitleDialog
            open={addingTitle}
            onOpenChange={setAddingTitle}
            pickLabel={tr("Выбрать", "Choose")}
            onPick={setSelected}
          />
        </>
      )}
    </section>
  );
}

function ReviewForm({
  media,
  initial,
  reload,
}: {
  media: MediaObjectSummary;
  initial: ReviewEditorData | null;
  reload: () => void;
}) {
  const { phase } = useAuthSession();
  const ultimate = useQuery({
    queryKey: ULTIMATE_QUERY_KEY,
    queryFn: ({ signal }) => fetchUltimate(signal),
    enabled: phase === "authenticated",
    // A subscription bought in another tab must lift the limit without a reload.
    refetchOnWindowFocus: "always",
  });
  // A failed refetch keeps the old answer, which may wrongly forbid a long text.
  const status = ultimate.isError ? undefined : ultimate.data;
  const maxBody = reviewBodyLimit(status);
  const canAddPhotos = status?.active !== false;
  const maxBodyRef = useRef(maxBody);
  const [session] = useState(
    () =>
      new DraftSession(media, initial, {
        create: async (input) => {
          const result = toCreatePayload(input, "draft", maxBodyRef.current);
          if (!result.ok)
            throw new ApiError(422, "VALIDATION_ERROR", result.message, {
              field: result.field,
              reason: result.reason,
            });
          return createReview(result.payload);
        },
        save: async (id, input) => {
          const result = toCreatePayload(
            { mediaObjectType: media.type, mediaObjectId: media.id, ...input },
            "draft",
            maxBodyRef.current,
          );
          if (!result.ok)
            throw new ApiError(422, "VALIDATION_ERROR", result.message, {
              field: result.field,
              reason: result.reason,
            });
          return updateReview(id, input);
        },
        publish: publishReview,
      }),
  );
  const formRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const viewport = window.visualViewport;
    const telegram = window.Telegram?.WebApp;
    const update = () => {
      const height = Math.min(
        viewport?.height ?? window.innerHeight,
        telegram?.viewportHeight || window.innerHeight,
      );
      const inset = Math.max(0, window.innerHeight - height - (viewport?.offsetTop ?? 0));
      formRef.current?.style.setProperty("--review-keyboard-inset", `${inset}px`);
    };
    update();
    viewport?.addEventListener("resize", update);
    viewport?.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    telegram?.onEvent?.("viewportChanged", update);
    return () => {
      viewport?.removeEventListener("resize", update);
      viewport?.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      telegram?.offEvent?.("viewportChanged", update);
    };
  }, []);
  const state = useSyncExternalStore(
    session.subscribe,
    session.snapshot,
    session.snapshot,
  );
  const [publishing, setPublishing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [photoRefused, setPhotoRefused] = useState(false);
  const [localError, setLocalError] = useState<ApiError | null>(null);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  // Nothing is scheduled while an error stands, so a new subscription has to resume the save itself.
  useEffect(() => {
    const grown = maxBody > maxBodyRef.current;
    maxBodyRef.current = maxBody;
    if (!grown) return;
    setLocalError((current) => (needsUltimate(current) ? null : current));
    if (needsUltimate(session.state.error)) void session.save().catch(() => {});
  }, [maxBody, session]);
  useEffect(() => {
    if (
      phase === "authenticated" &&
      session.state.error instanceof ApiError &&
      session.state.error.status === 401
    ) {
      void session.save().catch(() => {});
    }
  }, [phase, session]);
  useEffect(() => {
    session.resume();
    return () => session.dispose();
  }, [session]);
  const bodyLength = useMemo(
    () => unicodeLength(reviewBodyText(state.fields.body)),
    [state.fields.body],
  );
  // The text exists only in memory: the person must know that it cannot be saved.
  const unsavedForUltimate =
    state.dirty && (bodyLength > maxBody || needsUltimate(state.error));
  const photosRefusedByServer = isPhotoRefusal(state.error);
  useEffect(() => {
    const dirty = state.dirty;
    const telegram = window.Telegram?.WebApp;
    if (dirty) telegram?.enableClosingConfirmation?.();
    else telegram?.disableClosingConfirmation?.();
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (dirty) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    const click = (event: MouseEvent) => {
      const link = (event.target as Element)?.closest?.("a[href]");
      if (
        dirty &&
        link &&
        !window.confirm(
          unsavedForUltimate
            ? photosRefusedByServer
              ? tr(
                  "Обзор не сохранён из-за новых фото: изменения пропадут. Уберите фото или скопируйте текст. Всё равно уйти?",
                  "The review is not saved because of the new photos: your changes will be lost. Remove the photos or copy the text. Leave anyway?",
                )
              : tr(
                  "Обзор не сохранён из-за длины текста: изменения пропадут. Сначала скопируйте текст. Всё равно уйти?",
                  "The review is not saved because the text is too long: your changes will be lost. Copy the text first. Leave anyway?",
                )
            : tr(
                "Есть несохранённые изменения. Уйти со страницы?",
                "You have unsaved changes. Leave this page?",
              ),
        )
      ) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", click, true);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", click, true);
      telegram?.disableClosingConfirmation?.();
    };
  }, [state.dirty, unsavedForUltimate, photosRefusedByServer]);
  useEffect(() => {
    if (state.saved) void queryClient.invalidateQueries({ queryKey: ["my-reviews"] });
  }, [state.saved, queryClient]);
  const error = localError ?? state.error;
  const field = error instanceof ApiError ? error.details?.field : undefined;
  const serverTooLong = isBodyTooLong(state.error);
  // The server disagrees with the known status, most likely the subscription has ended.
  useEffect(() => {
    if (isBodyTooLong(state.error) || isPhotoRefusal(state.error))
      void queryClient.invalidateQueries({ queryKey: ULTIMATE_QUERY_KEY });
  }, [state.error, queryClient]);
  const fieldError = (name: string) =>
    field === name ? (
      <p className="create-review__error" role="alert">
        {message(error)}
      </p>
    ) : null;
  const change = (patch: Partial<typeof state.fields>) => {
    setLocalError(null);
    session.change(patch);
  };
  async function publish() {
    const result = toCreatePayload(
      { mediaObjectType: media.type, mediaObjectId: media.id, ...state.fields },
      "published",
      // The server publishes an already stored draft up to the longer limit.
      state.saved && !state.dirty ? MAX_ULTIMATE_REVIEW_BODY : maxBody,
    );
    if (!result.ok) {
      setLocalError(
        new ApiError(422, "VALIDATION_ERROR", result.message, {
          field: result.field,
          reason: result.reason,
        }),
      );
      return;
    }
    setPublishing(true);
    setLocalError(null);
    try {
      const published = await session.publish();
      await queryClient.invalidateQueries({ queryKey: ["review", published.id] });
      void queryClient.invalidateQueries({ queryKey: ["feed"] });
      // Публикация обзора завершает произведение в библиотеке автора и меняет оценку.
      void queryClient.invalidateQueries({ queryKey: libraryEntryQueryKey(media) });
      void queryClient.invalidateQueries({ queryKey: ["profile-library"] });
      navigate(`/reviews/${published.id}`);
    } catch {
      /* The session preserves text and exposes the error. */
    } finally {
      setPublishing(false);
    }
  }
  async function retry() {
    setLocalError(null);
    if (needsUltimate(session.state.error)) {
      const { data, isError } = await ultimate.refetch();
      // A longer limit resumes the save by itself, once the new limit is in place.
      if (reviewBodyLimit(isError ? undefined : data) > maxBody) return;
    }
    await session.save().catch(() => {});
  }
  // Only a publication is refused for an obscene word: the draft itself is saved.
  const saveError = profanityMessage(state.error) === null ? state.error : null;
  const [saveTone, saveLabel] = state.saving
    ? (["saving", tr("Сохраняется…", "Saving…")] as const)
    : saveError
      ? (["error", tr("Не удалось сохранить", "Could not save")] as const)
      : state.dirty
        ? (["dirty", tr("Есть несохранённые изменения", "Unsaved changes")] as const)
        : state.saved
          ? (["saved", tr("Сохранено", "Saved")] as const)
          : ([
              "idle",
              tr("Черновик сохранится автоматически", "The draft saves automatically"),
            ] as const);
  return (
    <section ref={formRef} className="create-review screen">
      <h1>{tr("Редактор обзора", "Review editor")}</h1>
      <div className="create-review__picked-block">
        <MediaPoster
          className="create-review__poster"
          title={media.title}
          posterUrl={media.posterUrl}
        />
        <div className="create-review__picked-info">
          <strong>{media.title}</strong>
          <span className="create-review__media-meta">{mediaMetaLine(media)}</span>
        </div>
      </div>
      {state.conflict ? (
        <div role="alert" className="create-review__conflict">
          <h2>
            {tr("Обзор изменён в другом месте", "The review was changed elsewhere")}
          </h2>
          <p>
            {tr(
              "Скопируйте свой текст перед загрузкой актуальной версии.",
              "Copy your text before loading the latest version.",
            )}
          </p>
          <textarea
            aria-label={tr("Ваш текст для копирования", "Your text to copy")}
            readOnly
            value={state.fields.body}
          />
          <CopyText text={state.fields.body} />
          <Button
            onClick={() => {
              if (
                window.confirm(
                  tr(
                    "Загрузить актуальную версию? Локальные правки будут заменены.",
                    "Load the latest version? Your local edits will be replaced.",
                  ),
                )
              )
                reload();
            }}
          >
            {tr("Загрузить актуальную версию", "Load the latest version")}
          </Button>
        </div>
      ) : null}
      <label className="create-review__field">
        {tr("Заголовок (необязательно)", "Headline (optional)")}
        <Input
          value={state.fields.title}
          disabled={publishing || state.conflict}
          aria-invalid={field === "title"}
          onChange={(event) => change({ title: event.target.value })}
        />
      </label>
      {fieldError("title")}
      <fieldset
        className="create-review__rating"
        disabled={publishing || state.conflict}
        aria-invalid={field === "rating"}
      >
        <legend>{tr("Оценка", "Rating")}</legend>
        <div className="create-review__rating-row">
          {Array.from({ length: 10 }, (_, index) => index + 1).map((score) => (
            <button
              type="button"
              key={score}
              aria-pressed={state.fields.rating === score}
              className={`create-review__score${state.fields.rating === score ? " is-active" : ""}`}
              onClick={() =>
                change({ rating: score === state.fields.rating ? null : score })
              }
            >
              {score}
            </button>
          ))}
        </div>
      </fieldset>
      {fieldError("rating")}
      <ReviewEditor
        value={state.fields.body}
        onChange={(body) => change({ body })}
        disabled={publishing || state.conflict}
        length={bodyLength}
        maxLength={maxBody}
        canAddPhotos={canAddPhotos}
        photoMissing={isBodyRefusal(state.error, "photo_not_found")}
        onPhotoRefused={() => setPhotoRefused(true)}
        onUploadingChange={setUploading}
      />
      {isPhotoRefusal(error) ? null : fieldError("body")}
      {photosRefusedByServer || (photoRefused && !canAddPhotos) ? (
        <p className="create-review__limit" role="alert">
          {tr(
            "Фото в обзорах доступны с review-hub ultimate.",
            "Photos in reviews are available with review-hub ultimate.",
          )}{" "}
          <Link to="/ultimate">{tr("Подробнее", "Learn more")}</Link>
        </p>
      ) : null}
      {serverTooLong || bodyLength > maxBody ? (
        <p className="create-review__limit">
          {tr(
            "Без подписки — до 20 000 символов, с review-hub ultimate — до 50 000.",
            "Up to 20,000 characters without a subscription, 50,000 with review-hub ultimate.",
          )}{" "}
          <Link to="/ultimate">{tr("Подробнее", "Learn more")}</Link>
        </p>
      ) : null}
      {unsavedForUltimate && !state.conflict ? (
        <CopyText text={state.fields.body} />
      ) : null}
      {error && !(field && FORM_FIELDS.has(field)) && !state.conflict ? (
        <p role="alert" className="create-review__error">
          {message(error)}
        </p>
      ) : null}
      <div className="create-review__actions">
        <p
          role="status"
          aria-live="polite"
          className={`create-review__status create-review__status--${saveTone}`}
        >
          {saveLabel}
        </p>
        <div className="create-review__buttons">
          {saveError && !state.conflict ? (
            <Button
              variant="secondary"
              disabled={state.saving || publishing}
              onClick={() => void retry()}
            >
              {tr("Повторить", "Retry")}
            </Button>
          ) : null}
          <Button
            disabled={
              publishing ||
              uploading ||
              state.conflict ||
              (state.saved?.status === "published" &&
                !state.dirty &&
                !state.saved.hasUnpublishedChanges)
            }
            aria-busy={publishing}
            onClick={() => void publish()}
          >
            {state.saved?.status === "published"
              ? tr("Обновить публикацию", "Update publication")
              : tr("Опубликовать", "Publish")}
          </Button>
        </div>
      </div>
      <Link to="/profile" className="create-review__my-link">
        {tr("Мои обзоры", "My reviews")}
      </Link>
    </section>
  );
}
/** Поля с подсказкой под собой; ошибки остальных (mediaObjectType/Id) — общим блоком. */
const FORM_FIELDS = new Set(["title", "rating", "body"]);
const MEDIA_FIELDS = new Set(["mediaObjectType", "mediaObjectId"]);

function CopyText({ text }: { text: string }) {
  const [result, setResult] = useState({ text, status: "" });
  const setStatus = (status: string) => setResult({ text, status });
  const failed = () =>
    setStatus(
      tr("Выделите и скопируйте текст вручную.", "Select and copy the text by hand."),
    );
  return (
    <>
      <Button
        onClick={() => {
          if (!navigator.clipboard) return failed();
          void navigator.clipboard
            .writeText(text)
            .then(() => setStatus(tr("Текст скопирован", "Text copied")), failed);
        }}
      >
        {tr("Скопировать текст", "Copy text")}
      </Button>
      <p role="status">{result.text === text ? result.status : ""}</p>
    </>
  );
}

/** A refusal a subscription would lift: by the server or by the check before sending. */
function needsUltimate(error: unknown): boolean {
  return (
    isBodyTooLong(error) ||
    isPhotoRefusal(error) ||
    (error instanceof ApiError && error.details?.reason === "over_limit")
  );
}

function isBodyTooLong(error: unknown): boolean {
  return isBodyRefusal(error, "too_long");
}

/** New photos without a subscription. */
function isPhotoRefusal(error: unknown): boolean {
  return isBodyRefusal(error, "ultimate_required");
}

function isBodyRefusal(error: unknown, reason: string): boolean {
  return (
    error instanceof ApiError &&
    error.details?.field === "body" &&
    error.details.reason === reason
  );
}

function message(error: unknown): string {
  const profanity = profanityMessage(error);
  if (profanity) return profanity;
  if (error instanceof ApiError && error.status === 413)
    return tr(
      "Текст слишком велик. Уменьшите размер текста или форматирования.",
      "The text is too large. Shorten the text or reduce formatting.",
    );
  if (error instanceof ApiError && error.status === 401)
    return tr(
      "Сессия истекла. Войдите повторно и повторите сохранение.",
      "Your session has expired. Sign in again and retry saving.",
    );
  if (error instanceof ApiError && MEDIA_FIELDS.has(error.details?.field ?? ""))
    return tr(
      "Произведение не найдено в каталоге. Выберите его заново.",
      "The title was not found in the catalog. Choose it again.",
    );
  if (error instanceof ApiError && error.details?.field) {
    const reasons: Record<string, string> = {
      required: tr("Заполните поле для публикации.", "Fill in this field to publish."),
      too_long: tr("Превышена допустимая длина.", "The maximum length is exceeded."),
      invalid: tr(
        "Недопустимое значение или форматирование.",
        "Invalid value or formatting.",
      ),
      too_many_photos: tr(
        `Не больше ${MAX_REVIEW_PHOTOS} фото в обзоре.`,
        `No more than ${MAX_REVIEW_PHOTOS} photos in a review.`,
      ),
      photo_not_found: tr(
        "Одно из фото недоступно. Удалите его и сохраните ещё раз.",
        "One of the photos is unavailable. Delete it and save again.",
      ),
    };
    if (error.details.reason) return reasons[error.details.reason] ?? error.message;
  }
  return error instanceof Error
    ? error.message
    : tr("Не удалось сохранить обзор.", "Could not save the review.");
}
