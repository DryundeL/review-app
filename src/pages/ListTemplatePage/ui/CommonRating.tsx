import { useMemo } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import {
  isMixedType,
  layoutFromResult,
  type Template,
  type TemplateRating,
} from "@/entities/list";
import { ApiError } from "@/shared/api";
import { plural, tr } from "@/shared/i18n";
import { Button } from "@/shared/ui";
import { ListBoard } from "@/widgets/ListBoard";

export function CommonRating({
  template,
  query,
}: {
  template: Template;
  query: UseQueryResult<TemplateRating>;
}) {
  const rating = query.data;
  const layout = useMemo(
    () => (rating ? layoutFromResult({ ...template, entries: rating.entries }) : null),
    [template, rating],
  );

  if (!rating || !layout) {
    if (!query.isError)
      return (
        <p className="muted" aria-busy="true">
          {tr("Загрузка…", "Loading…")}
        </p>
      );
    // The subscription of the author ended, or the template was hidden, after this page opened.
    if (query.error instanceof ApiError && query.error.status === 404)
      return (
        <p className="muted">{tr("Рейтинг недоступен", "The rating is unavailable")}</p>
      );
    return (
      <div className="list-page__cta" role="alert">
        <p className="list-page__cta-text">
          {tr("Не удалось загрузить рейтинг", "Could not load the rating")}
        </p>
        <Button
          type="button"
          variant="secondary"
          disabled={query.isFetching}
          onClick={() => void query.refetch()}
        >
          {tr("Повторить", "Retry")}
        </Button>
      </div>
    );
  }

  const { topsCount, minTops } = rating;
  if (topsCount < minTops) {
    const ru = plural(minTops, ["топа", "топов", "топов"], ["top", "tops"]);
    return (
      <p className="muted">
        {tr(
          `Рейтинг появится после ${minTops} ${ru}. Сейчас: ${topsCount}`,
          `The rating appears after ${minTops} ${ru}. Now: ${topsCount}`,
        )}
      </p>
    );
  }

  const showItemTypes = isMixedType(template.typeCode);
  const few = new Set(layout.unplaced);
  const fewLabel = tr("Мало оценок", "Few votes");
  return (
    <>
      {rating.entries.length > 0 ? (
        <ListBoard
          format={template.format}
          tiers={template.tiers}
          items={template.items}
          layout={layout}
          showItemTypes={showItemTypes}
        />
      ) : null}
      {few.size > 0 ? (
        <section aria-label={fewLabel}>
          <h2 className="list-page__few-title">{fewLabel}</h2>
          <ListBoard
            format="collection"
            tiers={[]}
            items={template.items.filter((item) => few.has(item.id))}
            showItemTypes={showItemTypes}
          />
        </section>
      ) : null}
    </>
  );
}
