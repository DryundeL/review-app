import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import type { ListFilters, ListScope } from "@/entities/list";
import { usePageMeta } from "@/shared/hooks";
import { Button } from "@/shared/ui";
import { ListsFeed, ListsHint } from "@/widgets/ListsFeed";
import { CreateTemplateModal } from "./CreateTemplateModal";
import "./MyListsPage.css";
import { tr } from "@/shared/i18n";

const TABS = [
  { id: "results", label: () => tr("Мои топы", "My tops") },
  { id: "templates", label: () => tr("Мои шаблоны", "My templates") },
] as const;

const STATUSES: {
  value: NonNullable<ListFilters["status"]> | "";
  label: () => string;
}[] = [
  { value: "", label: () => tr("Все", "All") },
  { value: "draft", label: () => tr("Черновики", "Drafts") },
  { value: "published", label: () => tr("Опубликованные", "Published") },
  { value: "unlisted", label: () => tr("По ссылке", "Link only") },
  { value: "hidden", label: () => tr("Скрыто модератором", "Hidden by a moderator") },
];

function parseStatus(value: string | null): ListFilters["status"] {
  return STATUSES.find((item) => item.value && item.value === value)?.value || undefined;
}

export function MyListsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  // ?create=template — пришли из «Создать топ → Свой набор с нуля».
  const [createOpen, setCreateOpen] = useState(
    () => searchParams.get("create") === "template",
  );
  const kind = searchParams.get("tab") === "templates" ? "templates" : "results";
  const status = parseStatus(searchParams.get("status"));

  usePageMeta({
    title: tr("Мои топы и шаблоны", "My tops and templates"),
    path: "/my-lists",
    noindex: true,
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

  const scope: ListScope = { kind, owner: "me" };
  const filters: ListFilters = { status };

  return (
    <section className="my-lists-page screen">
      <div className="my-lists-page__header">
        <h1 className="my-lists-page__title">
          {tr("Мои топы и шаблоны", "My tops and templates")}
        </h1>
      </div>

      <div className="my-lists-page__actions">
        <Button asChild>
          <Link to="/lists?create=1">{tr("Создать топ", "Create a top")}</Link>
        </Button>
      </div>

      <div
        className="my-lists-page__tabs"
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
                ? "my-lists-page__tab my-lists-page__tab--active"
                : "my-lists-page__tab"
            }
            onClick={() =>
              patchParams({ tab: tab.id === "templates" ? "templates" : undefined })
            }
          >
            {tab.label()}
          </button>
        ))}
      </div>

      <select
        className="my-lists-page__select"
        aria-label={tr("Статус", "Status")}
        value={status ?? ""}
        onChange={(event) => patchParams({ status: event.target.value || undefined })}
      >
        {STATUSES.map((item) => (
          <option key={item.value} value={item.value}>
            {item.label()}
          </option>
        ))}
      </select>

      {kind === "results" ? (
        <ListsHint>
          {tr(
            "Ваши расстановки. Черновики видите только вы.",
            "Your arrangements. Only you can see drafts.",
          )}
        </ListsHint>
      ) : (
        <ListsHint>
          {tr(
            "Ваши наборы элементов. По опубликованному набору свой топ может собрать любой.",
            "Your item sets. Anyone can make their own top from a published set.",
          )}
        </ListsHint>
      )}

      <ListsFeed
        scope={scope}
        filters={filters}
        emptyState={
          status ? (
            <p>{tr("Здесь ничего нет.", "Nothing here.")}</p>
          ) : kind === "results" ? (
            <>
              <p>{tr("У вас пока нет топов.", "You have no tops yet.")}</p>
              <Button asChild>
                <Link to="/lists?create=1">{tr("Создать топ", "Create a top")}</Link>
              </Button>
            </>
          ) : (
            <>
              <p>{tr("У вас пока нет своих наборов.", "You have no sets yet.")}</p>
              <Button type="button" onClick={() => setCreateOpen(true)}>
                {tr("Собрать набор", "Make a set")}
              </Button>
            </>
          )
        }
      />

      <CreateTemplateModal
        open={createOpen}
        onOpenChange={(next) => {
          setCreateOpen(next);
          if (!next && searchParams.has("create")) patchParams({ create: undefined });
        }}
      />
    </section>
  );
}
