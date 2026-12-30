import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import {
  addTitle,
  countryLabel,
  linkLabel,
  lookupTitle,
  type CatalogMediaObject,
  type MediaObjectSummary,
  type TitleLookup,
} from "@/entities/review";
import { UltimateNote } from "@/features/promote-ultimate";
import { tr } from "@/shared/i18n";
import { mediaObjectKey } from "@/shared/lib/mediaObject";
import { mediaTypeLabel, type MediaType } from "@/shared/types";
import { Button, Input, MediaPoster } from "@/shared/ui";
import { addTitleErrorText, needsUltimate } from "../model/addTitleError";
import "./AddTitle.css";

const URL_MAX = 2048;

type AddTitleFormProps = {
  /** The label of the button that takes a title already in the catalog. */
  pickLabel: string;
  onPick: (media: MediaObjectSummary) => void;
  /** Back to where the form was opened from; none when a window of its own closes it. */
  onBack?: () => void;
  /** A list of one type: a title of another type is shown but not taken. */
  onlyType?: MediaType;
  /** Keys of `mediaObjectKey` that cannot be taken again. */
  addedKeys?: ReadonlySet<string>;
};

export function AddTitleForm({
  pickLabel,
  onPick,
  onBack,
  onlyType,
  addedKeys,
}: AddTitleFormProps) {
  const queryClient = useQueryClient();
  const [url, setUrl] = useState("");
  const [found, setFound] = useState<(TitleLookup & { link: string }) | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const hintId = useId();
  const input = useRef<HTMLInputElement>(null);
  const card = useRef<HTMLDivElement>(null);
  // One request at a time; closing the window drops its answer.
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  // The field and the card replace each other, and the focus must not get lost.
  useEffect(() => (found ? card : input).current?.focus(), [found]);
  useEffect(() => {
    if (!error) return;
    input.current?.focus();
    // The next link is pasted over the refused one.
    input.current?.select();
  }, [error]);

  async function run<T>(
    work: (signal: AbortSignal) => Promise<T>,
    done: (value: T) => void,
  ) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError(null);
    try {
      const value = await work(controller.signal);
      if (!controller.signal.aborted) done(value);
    } catch (cause) {
      if (!controller.signal.aborted)
        setError(cause instanceof Error ? cause : new Error(String(cause)));
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  function find(event: FormEvent) {
    event.preventDefault();
    const link = url.trim();
    if (!link) return;
    void run(
      (signal) => lookupTitle(link, signal),
      (answer) => setFound({ ...answer, link }),
    );
  }

  /** `link` is the one that was looked up: the field may have changed meanwhile. */
  async function add(link: string) {
    const media = await addTitle(link);
    for (const key of ["search", "media-objects", "list-catalog-search"])
      void queryClient.invalidateQueries({ queryKey: [key] });
    return media;
  }

  const alert = error ? (
    <div className="add-title__error" role="alert">
      <p>{addTitleErrorText(error)}</p>
      {needsUltimate(error) ? (
        <UltimateNote>
          {tr("Подписка не активна.", "The subscription is not active.")}
        </UltimateNote>
      ) : null}
    </div>
  ) : null;

  if (!found)
    return (
      <form className="add-title" onSubmit={find}>
        <label className="add-title__field">
          {tr("Ссылка на произведение", "Link to a title")}
          <Input
            ref={input}
            type="url"
            inputMode="url"
            autoComplete="off"
            required
            maxLength={URL_MAX}
            placeholder="https://"
            aria-describedby={hintId}
            value={url}
            onChange={(event) => setUrl(event.target.value)}
          />
        </label>
        <p className="muted" id={hintId}>
          {tr(
            "Кинопоиск, IMDb, TMDB, Википедия, Shikimori, MyAnimeList, Steam, Open Library.",
            "Kinopoisk, IMDb, TMDB, Wikipedia, Shikimori, MyAnimeList, Steam, Open Library.",
          )}
        </p>
        {alert}
        <div className="add-title__actions">
          <Button type="submit" aria-busy={busy} aria-disabled={busy}>
            {busy ? tr("Ищем…", "Searching…") : tr("Найти", "Find")}
          </Button>
          {onBack ? (
            <Button variant="secondary" onClick={onBack}>
              {tr("Назад", "Back")}
            </Button>
          ) : null}
        </div>
      </form>
    );

  const { existing, candidate, similar } = found;
  const shown = existing ?? candidate!;
  const foreign = onlyType !== undefined && shown.type !== onlyType;
  const pickButton = (media: CatalogMediaObject) => {
    const added = addedKeys?.has(mediaObjectKey(media)) ?? false;
    return (
      <Button
        variant={existing ? "primary" : "secondary"}
        disabled={added}
        aria-label={existing ? undefined : `${pickLabel}: ${media.title}`}
        onClick={() => onPick(media)}
      >
        {added ? tr("Добавлено", "Added") : pickLabel}
      </Button>
    );
  };

  return (
    <div className="add-title" ref={card} tabIndex={-1}>
      <TitleCard media={shown} source={candidate?.source} />
      {foreign ? (
        <p className="add-title__note">
          {tr(
            `«${mediaTypeLabel(shown.type)}» сюда не подходит: в шаблоне только «${mediaTypeLabel(onlyType)}».`,
            `“${mediaTypeLabel(shown.type)}” does not fit: this template takes only “${mediaTypeLabel(onlyType)}”.`,
          )}
        </p>
      ) : existing ? (
        <p className="add-title__note">
          {tr("Уже есть в каталоге", "Already in the catalog")}
        </p>
      ) : similar.length > 0 ? (
        <section className="add-title__similar">
          <h3>{tr("Может быть, это оно?", "Maybe this one?")}</h3>
          <ul>
            {similar.map((media) => (
              <li key={mediaObjectKey(media)}>
                <TitleCard media={media} />
                {pickButton(media)}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {alert}
      <div className="add-title__actions">
        {foreign ? null : existing ? (
          pickButton(existing)
        ) : (
          <Button
            aria-busy={busy}
            aria-disabled={busy}
            onClick={() => void run(() => add(found.link), onPick)}
          >
            {tr("Добавить в каталог", "Add to the catalog")}
          </Button>
        )}
        <Button
          variant="secondary"
          disabled={busy}
          onClick={() => {
            setError(null);
            setFound(null);
          }}
        >
          {tr("Назад", "Back")}
        </Button>
      </div>
    </div>
  );
}

function TitleCard({
  media,
  source,
}: {
  media: Omit<MediaObjectSummary, "id"> & { countries: string[] };
  source?: { kind: string; url: string };
}) {
  const meta = [
    mediaTypeLabel(media.type),
    media.releaseYear,
    media.countries.map(countryLabel).join(", "),
  ].filter(Boolean);
  return (
    <div className="add-title__card">
      <MediaPoster
        className="add-title__poster"
        title={media.title}
        posterUrl={media.posterUrl}
      />
      <div className="add-title__text">
        <strong>{media.title}</strong>
        {media.originalTitle && media.originalTitle !== media.title ? (
          <span>{media.originalTitle}</span>
        ) : null}
        <span>{meta.join(" · ")}</span>
        {source ? (
          <a href={source.url} target="_blank" rel="noopener noreferrer nofollow">
            {tr("Источник", "Source")}: {linkLabel(source.kind)}{" "}
            <span aria-hidden>↗</span>
          </a>
        ) : null}
      </div>
    </div>
  );
}
