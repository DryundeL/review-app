import { useState } from "react";
import { Link } from "react-router-dom";
import {
  canSuggestCompletion,
  MAX_PROGRESS,
  progressUnitName,
  statusActionLabel,
  visibleTotal,
  type LibraryChange,
  type LibraryEntry,
} from "@/entities/library";
import { useAuthSession } from "@/features/auth";
import { tr } from "@/shared/i18n";
import { cn } from "@/shared/lib/cn";
import { mediaObjectKey, type MediaObjectRef } from "@/shared/lib/mediaObject";
import { Button } from "@/shared/ui";
import { useLibraryEntry } from "../model/useLibraryEntry";
import { StatusIcon } from "./StatusIcon";
import { StatusSheet } from "./StatusSheet";
import "./LibraryControl.css";

type LibraryControlProps = {
  media: MediaObjectRef;
  /** `compact` — круглая кнопка статуса для строк списков. */
  variant?: "full" | "compact";
};

const RATINGS = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1];

/** Статус, прогресс и быстрая оценка произведения. Гостю не показывается. */
export function LibraryControl({ media, variant = "full" }: LibraryControlProps) {
  const { profile } = useAuthSession();
  if (!profile) return null;
  return (
    <SignedInControl
      key={`${profile.id}:${mediaObjectKey(media)}`}
      accountId={profile.id}
      media={media}
      variant={variant}
    />
  );
}

function SignedInControl({
  accountId,
  media,
  variant,
}: Required<LibraryControlProps> & { accountId: string }) {
  const { query, entry, saveError, change, remove } = useLibraryEntry(media, accountId);
  const [sheetOpen, setSheetOpen] = useState(false);

  const loadFailed = entry === undefined && query.isError;
  const label = entry
    ? statusActionLabel(entry.status, media.type)
    : tr("В библиотеку", "Add to library");
  const errorText = loadFailed
    ? tr(
        "Не удалось загрузить запись. Нажмите, чтобы повторить.",
        "Could not load the entry. Tap to retry.",
      )
    : saveError
      ? tr("Не удалось сохранить изменение.", "Could not save the change.")
      : null;

  const trigger = {
    type: "button" as const,
    "aria-haspopup": "dialog" as const,
    "aria-expanded": sheetOpen,
    "aria-busy": query.isLoading,
    disabled: entry === undefined && !loadFailed,
    onClick: () => {
      if (loadFailed) void query.refetch();
      else setSheetOpen(true);
    },
  };
  const sheet = (
    <StatusSheet
      open={sheetOpen}
      onOpenChange={setSheetOpen}
      mediaType={media.type}
      entry={entry ?? null}
      onSelect={(status) => change({ status })}
      onRemove={remove}
    />
  );

  if (variant === "compact") {
    return (
      <>
        <button
          {...trigger}
          aria-label={
            errorText ??
            (entry ? tr(`${label}: изменить статус`, `${label}: change status`) : label)
          }
          title={errorText ?? label}
          className={cn(
            "library-toggle",
            entry && "library-toggle--on",
            errorText && "library-toggle--error",
          )}
        >
          <StatusIcon status={entry?.status ?? null} />
        </button>
        {sheet}
      </>
    );
  }

  return (
    <div className="library-control">
      <Button
        {...trigger}
        variant={entry ? "primary" : "secondary"}
        className={cn("library-control__status", entry && "is-on")}
      >
        <StatusIcon status={entry?.status ?? null} />
        {label}
      </Button>
      {entry ? <EntryDetails media={media} entry={entry} onChange={change} /> : null}
      {errorText ? (
        <p className="library-control__error" role="alert">
          {errorText}
        </p>
      ) : null}
      {sheet}
    </div>
  );
}

function EntryDetails({
  media,
  entry,
  onChange,
}: {
  media: MediaObjectRef;
  entry: LibraryEntry;
  onChange: (change: LibraryChange) => void;
}) {
  const showProgress = entry.progressUnit !== null && entry.status !== "completed";
  const review =
    entry.reviewRating !== null && entry.reviewId !== null
      ? { id: entry.reviewId, rating: entry.reviewRating }
      : null;
  const showRating = review !== null || entry.status !== "planned";
  if (!showProgress && !showRating) return null;

  return (
    <div className="library-control__details">
      {showProgress ? <ProgressField entry={entry} onChange={onChange} /> : null}
      {review ? (
        <Link className="library-control__review" to={`/reviews/${review.id}`}>
          {tr("Оценка в обзоре", "Review rating")}
          <strong>★ {review.rating}</strong>
        </Link>
      ) : showRating ? (
        <label className="library-control__field">
          <span>{tr("Оценка", "Rating")}</span>
          <select
            className="library-control__input"
            value={entry.rating ?? ""}
            onChange={(event) =>
              onChange({ rating: event.target.value ? Number(event.target.value) : null })
            }
          >
            <option value="">{tr("Нет", "None")}</option>
            {RATINGS.map((value) => (
              <option key={value} value={value}>
                ★ {value}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {canSuggestCompletion(entry) ? (
        <div className="library-control__suggestion" role="status">
          <span>
            {tr("Это всё, что есть в каталоге.", "That is all the catalog has.")}
          </span>
          <Button variant="secondary" onClick={() => onChange({ status: "completed" })}>
            {tr("Отметить:", "Mark as:")} {statusActionLabel("completed", media.type)}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function ProgressField({
  entry,
  onChange,
}: {
  entry: LibraryEntry;
  onChange: (change: LibraryChange) => void;
}) {
  /** Набранный, но ещё не применённый текст. */
  const [draft, setDraft] = useState<string | null>(null);
  // Тап по «+1» на iOS не снимает фокус с поля: считаем от набранного, а не от старого.
  const progress = Number(draft ?? entry.progress ?? 0);
  const total = visibleTotal(entry);
  const unit = entry.progressUnit ? progressUnitName(entry.progressUnit) : "";

  function commit() {
    if (draft === null) return;
    setDraft(null);
    const next = draft === "" ? null : Number(draft);
    if (next !== null && next > MAX_PROGRESS) return;
    if (next !== entry.progress) onChange({ progress: next });
  }

  return (
    <div className="library-control__field">
      <label className="library-control__progress">
        <span>{unit}</span>
        <input
          className="library-control__input library-control__input--number"
          inputMode="numeric"
          autoComplete="off"
          maxLength={6}
          placeholder="0"
          value={draft ?? entry.progress ?? ""}
          onChange={(event) => setDraft(event.target.value.replace(/\D/g, ""))}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
        />
      </label>
      {total !== null ? (
        <span className="library-control__total">
          {tr("из", "of")} {total}
        </span>
      ) : null}
      <button
        type="button"
        className="library-control__plus"
        aria-label={tr(`${unit}: прибавить 1`, `${unit}: add 1`)}
        disabled={progress >= MAX_PROGRESS}
        onClick={() => {
          setDraft(null);
          onChange({ progress: progress + 1 });
        }}
      >
        +1
      </button>
    </div>
  );
}
