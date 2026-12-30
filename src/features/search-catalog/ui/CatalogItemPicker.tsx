import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { isMixedType } from "@/entities/list";
import { fetchSearch, sanitizeSearchQuery, type SearchMediaHit } from "@/entities/search";
import { AddTitleForm, AddTitleLine } from "@/features/add-title";
import { isMediaType, mediaTypeLabel } from "@/shared/types";
import { ApiError } from "@/shared/api";
import { useDebouncedValue } from "@/shared/hooks";
import { Button, Input, MediaPoster, Modal } from "@/shared/ui";
import { tr } from "@/shared/i18n";
import { mediaObjectKey } from "@/shared/lib/mediaObject";
import "./CatalogItemPicker.css";

const QUERY_MAX = 100;
const SEARCH_LIMIT = 20;

type CatalogItemPickerProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Код типа; MIXED_TYPE_CODE — произведения любых типов. */
  typeCode: string;
  /** Ключи `mediaObjectKey` уже добавленных произведений. */
  addedKeys: ReadonlySet<string>;
  /** Лимит достигнут: добавлять нельзя, текст объясняет почему. */
  fullText?: string | null;
  onAdd: (hit: SearchMediaHit) => void;
};

export function CatalogItemPicker({
  open,
  onOpenChange,
  typeCode,
  addedKeys,
  fullText = null,
  onAdd,
}: CatalogItemPickerProps) {
  const [text, setText] = useState("");
  const [byLink, setByLink] = useState(false);
  const [addedTitle, setAddedTitle] = useState("");
  // The window opens with the search, however it was closed.
  useEffect(() => {
    if (open) return;
    setByLink(false);
    setAddedTitle("");
  }, [open]);
  const debounced = useDebouncedValue(text, 300);
  const q = sanitizeSearchQuery(debounced);

  const query = useQuery({
    queryKey: ["list-catalog-search", q],
    queryFn: ({ signal }) => fetchSearch({ q: q!, limit: SEARCH_LIMIT }, signal),
    enabled: open && q !== null,
    staleTime: 60 * 1000,
  });
  const mixed = isMixedType(typeCode);
  // Смешанный шаблон принимает произведения любых типов.
  const hits = (query.data?.mediaObjects ?? []).filter(
    (hit) => mixed || hit.type === typeCode,
  );

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={
        byLink
          ? tr("Добавить по ссылке", "Add by a link")
          : tr("Добавить из каталога", "Add from catalog")
      }
    >
      {byLink ? (
        <AddTitleForm
          pickLabel={tr("Добавить", "Add")}
          onlyType={isMediaType(typeCode) ? typeCode : undefined}
          addedKeys={addedKeys}
          onBack={() => setByLink(false)}
          onPick={(media) => {
            setByLink(false);
            setAddedTitle(media.title);
            onAdd(media);
          }}
        />
      ) : (
        <div className="catalog-picker">
          <Input
            type="search"
            aria-label={tr("Поиск в каталоге", "Search the catalog")}
            placeholder={tr("Название произведения", "Title name")}
            maxLength={QUERY_MAX}
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setAddedTitle("");
            }}
          />
          {addedTitle ? (
            <p className="muted" role="status">
              {tr("Добавлено", "Added")}: {addedTitle}
            </p>
          ) : null}
          {fullText ? <p className="muted">{fullText}</p> : null}
          {q === null ? (
            <p className="muted">{tr("Введите название.", "Enter a title.")}</p>
          ) : query.isPending ? (
            <p className="muted" aria-busy="true">
              {tr("Поиск…", "Searching…")}
            </p>
          ) : query.isError ? (
            <p className="catalog-picker__error" role="alert">
              {query.error instanceof ApiError
                ? query.error.message
                : tr("Не удалось выполнить поиск.", "Search failed.")}
            </p>
          ) : hits.length === 0 ? (
            <p className="muted">{tr("Ничего не найдено.", "Nothing found.")}</p>
          ) : (
            <ul className="catalog-picker__hits">
              {hits.map((hit) => {
                const added = addedKeys.has(mediaObjectKey(hit));
                return (
                  <li key={mediaObjectKey(hit)} className="catalog-picker__hit">
                    <MediaPoster
                      className="catalog-picker__thumb"
                      title={hit.title}
                      posterUrl={hit.posterUrl}
                    />
                    <span className="catalog-picker__title">
                      {hit.title}
                      {mixed ? (
                        <span className="catalog-picker__type">
                          {mediaTypeLabel(hit.type)}
                        </span>
                      ) : null}
                    </span>
                    <Button
                      variant="secondary"
                      disabled={added || fullText !== null}
                      aria-label={
                        added
                          ? `${hit.title}: ${tr("уже добавлено", "already added")}`
                          : `${tr("Добавить", "Add")} ${hit.title}`
                      }
                      onClick={() => onAdd(hit)}
                    >
                      {added ? tr("Добавлено", "Added") : tr("Добавить", "Add")}
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
          {query.data && fullText === null ? (
            <AddTitleLine onOpen={() => setByLink(true)} />
          ) : null}
        </div>
      )}
    </Modal>
  );
}
