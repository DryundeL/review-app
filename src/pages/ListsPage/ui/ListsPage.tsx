import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuthSession } from "@/features/auth";
import {
  MIXED_TYPE_CODE,
  type Format,
  type ListFilters,
  type ListScope,
} from "@/entities/list";
import { fetchReviewTypes, reviewTypeLabel } from "@/entities/settings";
import { useDebouncedValue, usePageMeta } from "@/shared/hooks";
import { metaForPath } from "@/shared/lib/pageMeta";
import { Button, Input } from "@/shared/ui";
import { formatLabel } from "@/widgets/ListCard";
import { ListsFeed, ListsHint } from "@/widgets/ListsFeed";
import { CreateTopModal } from "./CreateTopModal";
import "./ListsPage.css";
import { tr } from "@/shared/i18n";

// Топы — то, ради чего приходят; шаблоны — заготовки, из которых их составляют.
const TABS = [
  { id: "results", label: () => tr("Топы", "Tops") },
  { id: "templates", label: () => tr("Шаблоны", "Templates") },
] as const;

const FORMATS: Format[] = ["tiers", "ranked", "collection"];
const Q_MAX = 100;

function parseFormat(value: string | null): Format | undefined {
  return FORMATS.find((format) => format === value);
}

export function ListsPage() {
  const { profile } = useAuthSession();
  const [searchParams, setSearchParams] = useSearchParams();
  const kind = searchParams.get("tab") === "templates" ? "templates" : "results";
  const type = searchParams.get("type") || undefined;
  const format = parseFormat(searchParams.get("format"));
  const urlQ = searchParams.get("q") ?? "";

  const [q, setQ] = useState(urlQ.slice(0, Q_MAX));
  // ?create=1 — пришли из меню «Добавить → Топ» или из «Моих топов». Берём из URL, а не
  // только при монтировании: «Добавить → Топ» на этой же странице её не перемонтирует.
  const [localCreateOpen, setLocalCreateOpen] = useState(false);
  const createOpen = localCreateOpen || searchParams.get("create") === "1";
  function setCreateOpen(next: boolean) {
    setLocalCreateOpen(next);
    if (!next && searchParams.has("create")) patchParams({ create: undefined });
  }
  const debouncedQ = useDebouncedValue(q, 300).trim();

  usePageMeta(metaForPath("/lists"));

  const typesQuery = useQuery({
    queryKey: ["review-types"],
    queryFn: ({ signal }) => fetchReviewTypes(signal),
    staleTime: 5 * 60 * 1000,
  });

  function patchParams(patch: Record<string, string | undefined>) {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const [key, value] of Object.entries(patch)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        return next;
      },
      { replace: true },
    );
  }

  // Поисковая строка попадает в URL только после debounce.
  useEffect(() => {
    if (debouncedQ !== urlQ.trim()) patchParams({ q: debouncedQ || undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedQ]);

  const scope: ListScope = { kind, owner: "all" };
  const filters: ListFilters = {
    q: debouncedQ || undefined,
    type,
    format,
  };

  return (
    <section className="lists-page">
      <div className="lists-page__header">
        <h1 className="lists-page__title">{tr("Топы", "Tops")}</h1>
        {profile ? (
          <Button asChild variant="secondary" className="lists-page__mine">
            <Link to="/my-lists">
              {tr("Мои топы и шаблоны", "My tops and templates")}
            </Link>
          </Button>
        ) : null}
      </div>

      <div
        className="lists-page__tabs"
        role="tablist"
        aria-label={tr("Раздел", "Section")}
      >
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={kind === tab.id}
            className={
              kind === tab.id
                ? "lists-page__tab lists-page__tab--active"
                : "lists-page__tab"
            }
            onClick={() =>
              patchParams({ tab: tab.id === "templates" ? "templates" : undefined })
            }
          >
            {tab.label()}
          </button>
        ))}
      </div>

      <ListsHint
        action={
          <Button type="button" variant="secondary" onClick={() => setCreateOpen(true)}>
            {tr("Создать топ", "Create a top")}
          </Button>
        }
      >
        {kind === "results"
          ? tr(
              "Тир-листы, рейтинги и подборки пользователей. Понравился — соберите свой вариант",
              "Tier lists, rankings and collections by users. Like one? Make your own version",
            )
          : tr(
              "Откройте набор и расставьте элементы по-своему",
              "Open a set and arrange the items your way",
            )}
      </ListsHint>

      <Input
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        placeholder={tr("Поиск по названию", "Search by title")}
        aria-label={tr("Поиск по названию", "Search by title")}
        maxLength={Q_MAX}
        value={q}
        onChange={(event) => setQ(event.target.value)}
      />

      <div className="lists-page__filters">
        <select
          className="lists-page__select"
          aria-label={tr("Тип произведения", "Media type")}
          value={type ?? ""}
          onChange={(event) => patchParams({ type: event.target.value || undefined })}
        >
          <option value="">{tr("Все типы", "All types")}</option>
          {(typesQuery.data ?? []).map((item) => (
            <option key={item.code} value={item.code}>
              {reviewTypeLabel(item)}
            </option>
          ))}
          <option value={MIXED_TYPE_CODE}>{tr("Смешанные", "Mixed")}</option>
        </select>
        <select
          className="lists-page__select"
          aria-label={tr("Формат", "Format")}
          value={format ?? ""}
          onChange={(event) => patchParams({ format: event.target.value || undefined })}
        >
          <option value="">{tr("Все форматы", "All formats")}</option>
          {FORMATS.map((item) => (
            <option key={item} value={item}>
              {formatLabel(item)}
            </option>
          ))}
        </select>
      </div>

      <ListsFeed
        scope={scope}
        filters={filters}
        emptyState={
          kind === "results" ? (
            <>
              <p>{tr("Топов пока нет. Станьте первым.", "No tops yet. Be the first.")}</p>
              <Button type="button" onClick={() => setCreateOpen(true)}>
                {tr("Создать топ", "Create a top")}
              </Button>
            </>
          ) : (
            <p>
              {tr(
                "Шаблонов по этим условиям нет. Попробуйте изменить поиск или фильтры.",
                "No templates match. Try changing the search or filters.",
              )}
            </p>
          )
        }
      />
      <CreateTopModal open={createOpen} onOpenChange={setCreateOpen} />
    </section>
  );
}
