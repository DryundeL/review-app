import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useMemo, useRef, useState, type ChangeEvent } from "react";
import { useNavigate } from "react-router-dom";
import { createBattle, type BattleDuration } from "@/entities/battle";
import { MIXED_TYPE_CODE } from "@/entities/list";
import type { SearchMediaHit } from "@/entities/search";
import { ULTIMATE_QUERY_KEY } from "@/entities/ultimate";
import { UltimateNote, useWithoutUltimate } from "@/features/promote-ultimate";
import { CatalogItemPicker } from "@/features/search-catalog";
import { ApiError } from "@/shared/api";
import {
  confirmLeave,
  isOnUnsavedGuardEntry,
  useUnsavedChangesGuard,
} from "@/shared/hooks";
import { plural, tr } from "@/shared/i18n";
import { mediaObjectKey } from "@/shared/lib/mediaObject";
import { mediaTypeLabel } from "@/shared/types";
import { Button, Input, MediaPoster, Modal } from "@/shared/ui";
import {
  isDraftDirty,
  isDraftReady,
  isOptionEmpty,
  LIMITS,
  maxOptions,
  newDraft,
  newOption,
  optionFromCatalog,
  toBattleInput,
  type DraftOption,
} from "../model/battleDraft";
import { createError } from "../model/createError";
import { useOptionUploads } from "../model/useOptionUploads";
import "./CreateBattlePage.css";

const ACCEPT = "image/jpeg,image/png,image/webp";
const DURATIONS: (BattleDuration | null)[] = [null, 1, 3, 7];

function daysText(days: BattleDuration): string {
  return `${days} ${plural(days, ["день", "дня", "дней"], ["day", "days"])}`;
}

export function CreateBattlePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const withoutUltimate = useWithoutUltimate();
  const [draft, setDraft] = useState(newDraft);
  const [questionError, setQuestionError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  /** Ошибки вариантов по ключу: при удалении соседа номер варианта меняется. */
  const [optionErrors, setOptionErrors] = useState<ReadonlyMap<string, string>>(
    new Map(),
  );
  const [pickerFor, setPickerFor] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const uploadTarget = useRef<string | null>(null);

  function setOptionError(key: string, text: string | null) {
    setOptionErrors((errors) => {
      const next = new Map(errors);
      if (text) next.set(key, text);
      else next.delete(key);
      return next;
    });
  }

  function updateOption(key: string, update: (option: DraftOption) => DraftOption) {
    setOptionError(key, null);
    setFormError(null);
    setDraft((current) => ({
      ...current,
      options: current.options.map((option) =>
        option.key === key ? update(option) : option,
      ),
    }));
  }

  const uploads = useOptionUploads({
    onUploaded: (key, image) =>
      updateOption(key, (option) => ({
        ...option,
        imageId: image.id,
        imageUrl: image.url,
      })),
    onFailed: (key, error) =>
      setOptionError(
        key,
        error instanceof Error
          ? error.message
          : tr("Не удалось загрузить фото.", "Could not upload the photo."),
      ),
  });

  const publish = useMutation({
    mutationFn: () => createBattle(toBattleInput(draft)),
    onSuccess: (battle) => {
      queryClient.setQueryData(["battle", battle.id], battle);
      void queryClient.invalidateQueries({ queryKey: ["feed"] });
      void queryClient.invalidateQueries({ queryKey: ["battles"] });
    },
  });

  const dirty = isDraftDirty(draft) && !publish.isSuccess;
  useUnsavedChangesGuard(dirty);

  const addedKeys = useMemo(
    () =>
      new Set(
        draft.options.flatMap(({ catalog }) =>
          catalog ? [mediaObjectKey(catalog)] : [],
        ),
      ),
    [draft.options],
  );
  const canPublish =
    isDraftReady(draft) && uploads.pending.size === 0 && !publish.isPending;

  function removeOption(key: string) {
    uploads.cancel(key);
    setOptionError(key, null);
    setDraft((current) => ({
      ...current,
      options:
        current.options.length > LIMITS.minOptions
          ? current.options.filter((option) => option.key !== key)
          : // Меньше двух вариантов не бывает: такой вариант очищаем.
            current.options.map((option) => (option.key === key ? newOption() : option)),
    }));
  }

  function chooseFile(key: string) {
    uploadTarget.current = key;
    fileInput.current?.click();
  }

  function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    const key = uploadTarget.current;
    if (!file || !key) return;
    setOptionError(key, null);
    void uploads.upload(key, file);
  }

  function pickFromCatalog(hit: SearchMediaHit) {
    if (!pickerFor) return;
    uploads.cancel(pickerFor);
    updateOption(pickerFor, (option) => optionFromCatalog(option.key, hit));
    setPickerFor(null);
  }

  function handlePublish() {
    setFormError(null);
    setQuestionError(null);
    publish.mutate(undefined, {
      onSuccess: (battle) =>
        navigate(`/battles/${battle.id}`, { replace: isOnUnsavedGuardEntry() }),
      onError: (cause) => {
        setConfirmOpen(false);
        const apiError =
          cause instanceof ApiError ? cause : new ApiError(0, "UNKNOWN", cause.message);
        // The server disagrees with the known status, most likely the subscription has ended.
        if (apiError.details?.reason === "ultimate_required")
          void queryClient.invalidateQueries({ queryKey: ULTIMATE_QUERY_KEY });
        const error = createError(apiError);
        const option =
          error.option === undefined ? undefined : draft.options[error.option];
        if (error.question) setQuestionError(error.text);
        else if (option) setOptionError(option.key, error.text);
        else setFormError(error.text);
      },
    });
  }

  function leave() {
    if (confirmLeave(dirty)) navigate("/battles", { replace: isOnUnsavedGuardEntry() });
  }

  return (
    <section className="battle-editor screen">
      <header className="battle-editor__header">
        <h1 className="battle-editor__title">{tr("Новая битва", "New battle")}</h1>
        <Button variant="ghost" disabled={publish.isPending} onClick={leave}>
          {tr("Отмена", "Cancel")}
        </Button>
      </header>

      <fieldset className="battle-editor__form" disabled={publish.isPending}>
        <label className="battle-editor__field">
          {tr("Вопрос", "Question")}
          <Input
            maxLength={LIMITS.text}
            placeholder={tr("Что лучше?", "Which is better?")}
            aria-invalid={questionError ? true : undefined}
            value={draft.question}
            onChange={(event) => {
              const question = event.target.value;
              setQuestionError(null);
              setFormError(null);
              setDraft((current) => ({ ...current, question }));
            }}
          />
          <FieldError text={questionError} />
        </label>

        <input
          ref={fileInput}
          type="file"
          accept={ACCEPT}
          aria-label={tr("Фото варианта", "Option photo")}
          hidden
          onChange={handleFile}
        />
        <ol className="battle-editor__options">
          {draft.options.map((option, index) => (
            <OptionEditor
              key={option.key}
              option={option}
              number={index + 1}
              uploading={uploads.pending.has(option.key)}
              error={optionErrors.get(option.key)}
              removable={draft.options.length > LIMITS.minOptions}
              onTitle={(title) =>
                updateOption(option.key, (current) => ({ ...current, title }))
              }
              onCatalog={() => setPickerFor(option.key)}
              onPhoto={() => chooseFile(option.key)}
              onRemove={() => removeOption(option.key)}
            />
          ))}
        </ol>
        {draft.options.length < maxOptions(withoutUltimate) ? (
          <Button
            variant="secondary"
            onClick={() =>
              setDraft((current) => ({
                ...current,
                options: [...current.options, newOption()],
              }))
            }
          >
            {tr("Добавить вариант", "Add an option")}
          </Button>
        ) : null}

        <fieldset className="battle-editor__duration">
          <legend>{tr("Когда закончится", "When it ends")}</legend>
          {DURATIONS.map((days) => (
            <label key={days}>
              <input
                type="radio"
                name="battle-duration"
                checked={draft.durationDays === days}
                disabled={days !== null && withoutUltimate}
                onChange={() => {
                  setFormError(null);
                  setDraft((current) => ({ ...current, durationDays: days }));
                }}
              />
              {days === null ? tr("Без срока", "Never") : daysText(days)}
            </label>
          ))}
        </fieldset>
        {withoutUltimate ? (
          <UltimateNote>
            {tr(
              "До 8 вариантов и срок битвы — с review-hub ultimate.",
              "Up to 8 options and an end of the battle come with review-hub ultimate.",
            )}
          </UltimateNote>
        ) : null}
      </fieldset>

      <FieldError text={formError} />
      <Button disabled={!canPublish} onClick={() => setConfirmOpen(true)}>
        {tr("Опубликовать", "Publish")}
      </Button>

      <CatalogItemPicker
        open={pickerFor !== null}
        onOpenChange={(open) => {
          if (!open) setPickerFor(null);
        }}
        typeCode={MIXED_TYPE_CODE}
        addedKeys={addedKeys}
        onAdd={pickFromCatalog}
      />
      <Modal
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={tr("Опубликовать битву?", "Publish the battle?")}
      >
        <p className="battle-editor__warning">
          {tr(
            "После публикации изменить битву нельзя, можно только удалить.",
            "A published battle cannot be changed, only deleted.",
          )}
          {draft.durationDays
            ? ` ${tr(
                `Голосование закончится через ${daysText(draft.durationDays)}.`,
                `Voting ends in ${daysText(draft.durationDays)}.`,
              )}`
            : null}
        </p>
        <div className="battle-editor__confirm">
          <Button
            variant="secondary"
            disabled={publish.isPending}
            onClick={() => setConfirmOpen(false)}
          >
            {tr("Отмена", "Cancel")}
          </Button>
          <Button disabled={!canPublish} onClick={handlePublish}>
            {publish.isPending
              ? tr("Публикуем…", "Publishing…")
              : tr("Опубликовать", "Publish")}
          </Button>
        </div>
      </Modal>
    </section>
  );
}

type OptionEditorProps = {
  option: DraftOption;
  number: number;
  uploading: boolean;
  error: string | undefined;
  removable: boolean;
  onTitle: (title: string) => void;
  onCatalog: () => void;
  onPhoto: () => void;
  onRemove: () => void;
};

function OptionEditor({
  option,
  number,
  uploading,
  error,
  removable,
  onTitle,
  onCatalog,
  onPhoto,
  onRemove,
}: OptionEditorProps) {
  const label = `${tr("Вариант", "Option")} ${number}`;
  const needsPhoto = Boolean(option.catalog) && !option.imageUrl && !uploading;
  return (
    <li className="battle-editor__option" aria-label={label}>
      <MediaPoster
        className="battle-editor__thumb"
        title={option.title}
        posterUrl={option.imageUrl}
      />
      <div className="battle-editor__fields">
        <Input
          aria-label={`${label}: ${tr("название", "title")}`}
          aria-invalid={error ? true : undefined}
          maxLength={LIMITS.text}
          placeholder={label}
          value={option.title}
          onChange={(event) => onTitle(event.target.value)}
        />
        {option.catalog ? (
          <span className="battle-editor__note">
            {tr("Из каталога", "From catalog")} · {mediaTypeLabel(option.catalog.type)}
          </span>
        ) : null}
        {needsPhoto ? (
          <span className="battle-editor__note">
            {tr("Постера нет — добавьте своё фото", "No poster — add your own photo")}
          </span>
        ) : null}
        <div className="battle-editor__actions">
          <Button
            variant="secondary"
            aria-label={`${label}: ${tr("из каталога", "from catalog")}`}
            onClick={onCatalog}
          >
            {tr("Из каталога", "From catalog")}
          </Button>
          <Button
            variant="secondary"
            aria-label={`${label}: ${tr("своё фото", "own photo")}`}
            aria-busy={uploading || undefined}
            onClick={onPhoto}
          >
            {uploading ? tr("Загрузка…", "Uploading…") : tr("Своё фото", "Own photo")}
          </Button>
          {removable || uploading || !isOptionEmpty(option) ? (
            <Button variant="ghost" onClick={onRemove}>
              {removable ? tr("Удалить", "Delete") : tr("Очистить", "Clear")}
              <span className="sr-only"> {label}</span>
            </Button>
          ) : null}
        </div>
        <FieldError text={error} />
      </div>
    </li>
  );
}

function FieldError({ text }: { text: string | null | undefined }) {
  if (!text) return null;
  return (
    <p className="battle-editor__error" role="alert">
      {text}
    </p>
  );
}
