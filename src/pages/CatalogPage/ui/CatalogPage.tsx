import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { fetchCatalogIndex } from "@/entities/catalog";
import { genreLabel } from "@/entities/review";
import { usePageMeta } from "@/shared/hooks";
import { tr } from "@/shared/i18n";
import { catalogPath } from "@/shared/lib/catalogPath";
import { metaForPath } from "@/shared/lib/pageMeta";
import { mediaTypePluralLabel } from "@/shared/types";
import { Button } from "@/shared/ui";
import "./CatalogPage.css";

/** Остальные жанры — на странице типа. */
const GENRES_SHOWN = 6;

export function CatalogPage() {
  const query = useQuery({
    queryKey: ["catalog"],
    queryFn: ({ signal }) => fetchCatalogIndex(signal),
  });
  usePageMeta(metaForPath("/catalog"));

  return (
    <section className="catalog screen" aria-busy={query.isLoading}>
      <h1>{tr("Каталог", "Catalog")}</h1>
      {query.isLoading ? <p role="status">{tr("Загрузка…", "Loading…")}</p> : null}
      {query.isError ? (
        <div role="alert">
          <p>{tr("Не удалось загрузить каталог.", "Could not load the catalog.")}</p>
          <Button variant="secondary" onClick={() => void query.refetch()}>
            {tr("Повторить", "Retry")}
          </Button>
        </div>
      ) : null}
      {query.data ? (
        <ul className="catalog__types">
          {query.data.map((section) => (
            <li key={section.type}>
              <h2>
                <Link to={catalogPath(section.type)}>
                  {mediaTypePluralLabel(section.type)}
                </Link>{" "}
                <span className="catalog__count">{section.count}</span>
              </h2>
              {section.genres.length ? (
                <ul className="catalog__genres">
                  {section.genres.slice(0, GENRES_SHOWN).map((genre) => (
                    <li key={genre.slug}>
                      <Link to={catalogPath(section.type, genre.slug)}>
                        {genreLabel(genre.genre)}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
