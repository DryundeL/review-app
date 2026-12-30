import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { fetchTemplateRating, type Template } from "@/entities/list";
import { tr } from "@/shared/i18n";
import { CommonRating } from "./CommonRating";

const TABS = ["own", "rating"] as const;
type Tab = (typeof TABS)[number];

/** The server counts no more people than this. */
const TOPS_MAX = 1000;

/**
 * "Make your own" (children) and the common rating. Both panels stay mounted, and the first one
 * stays in the same place without a rating: an unsaved arrangement must survive either change.
 */
export function TemplateTabs({
  template,
  children,
}: {
  template: Template;
  children: ReactNode;
}) {
  const baseId = useId();
  const [searchParams] = useSearchParams();
  const [chosen, setChosen] = useState<Tab>(() =>
    searchParams.get("tab") === "rating" ? "rating" : "own",
  );
  const buttons = useRef<Partial<Record<Tab, HTMLButtonElement | null>>>({});
  const { hasRating } = template;
  const tab = hasRating ? chosen : "own";
  const query = useQuery({
    queryKey: ["list-template-rating", template.id],
    queryFn: ({ signal }) => fetchTemplateRating(template.id, signal),
    enabled: tab === "rating",
    // A person comes here right after publishing a top and expects to find it counted.
    staleTime: 0,
  });

  function choose(next: Tab) {
    setChosen(next);
    const url = new URL(window.location.href);
    if (next === "rating") url.searchParams.set("tab", next);
    else url.searchParams.delete("tab");
    // Not a router navigation: it would drop the mark of useUnsavedChangesGuard.
    window.history.replaceState(window.history.state, "", url);
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const next = tab === "own" ? "rating" : "own";
    choose(next);
    buttons.current[next]?.focus();
  }

  const count = query.data?.topsCount;
  const labels: Record<Tab, string> = {
    own: tr("Собрать свой", "Make your own"),
    rating:
      tr("Общий рейтинг", "Common rating") +
      (count === undefined ? "" : ` · ${count >= TOPS_MAX ? `${TOPS_MAX}+` : count}`),
  };
  const panelProps = (name: Tab) =>
    hasRating
      ? {
          id: `${baseId}-${name}-panel`,
          role: "tabpanel",
          "aria-labelledby": `${baseId}-${name}`,
          hidden: tab !== name,
        }
      : {};

  return (
    <>
      {hasRating ? (
        <div
          className="list-page__tabs"
          role="tablist"
          aria-label={tr("Разделы шаблона", "Template sections")}
          onKeyDown={onKeyDown}
        >
          {TABS.map((name) => (
            <button
              key={name}
              ref={(node) => {
                buttons.current[name] = node;
              }}
              id={`${baseId}-${name}`}
              type="button"
              role="tab"
              aria-selected={tab === name}
              aria-controls={`${baseId}-${name}-panel`}
              tabIndex={tab === name ? 0 : -1}
              className={
                tab === name ? "list-page__tab list-page__tab--active" : "list-page__tab"
              }
              onClick={() => choose(name)}
            >
              {labels[name]}
            </button>
          ))}
        </div>
      ) : null}
      <div key="own" className="list-page__panel" {...panelProps("own")}>
        {children}
      </div>
      {hasRating ? (
        <div key="rating" className="list-page__panel" {...panelProps("rating")}>
          <CommonRating template={template} query={query} />
        </div>
      ) : null}
    </>
  );
}
