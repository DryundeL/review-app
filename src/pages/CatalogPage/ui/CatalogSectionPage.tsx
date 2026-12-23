import { useQuery } from "@tanstack/react-query";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { fetchCatalogPage, type CatalogPage, type CatalogWork } from "@/entities/catalog";
import { genreLabel } from "@/entities/review";
import { ApiError } from "@/shared/api";
import { appConfig } from "@/shared/config";
import { usePageMeta } from "@/shared/hooks";
import { getLocale, plural, tr } from "@/shared/i18n";
import { localizedPath } from "@/shared/i18n/localePath";
import { catalogPath, paginationItems, parseCatalogPage } from "@/shared/lib/catalogPath";
import { mediaObjectPath } from "@/shared/lib/mediaObject";
import { truncateMeta, type PageMeta } from "@/shared/lib/pageMeta";
import { mediaTypePluralLabel } from "@/shared/types";
import { Breadcrumbs, Button, MediaPoster, type Crumb } from "@/shared/ui";
import "./CatalogPage.css";

export function CatalogSectionPage() {
  const { mediaType = "", genre: slug } = useParams<{
    mediaType: string;
    genre: string;
  }>();
  const [searchParams] = useSearchParams();
  const page = parseCatalogPage(searchParams.get("page"));
  const query = useQuery({
    queryKey: ["catalog-page", mediaType, slug ?? null, page],
    queryFn: ({ signal }) => fetchCatalogPage({ type: mediaType, slug, page }, signal),
  });
  const data = query.data;
  const notFound = query.error instanceof ApiError && query.error.status === 404;
  usePageMeta(
    data ? sectionMeta(data) : { title: tr("Каталог", "Catalog"), noindex: notFound },
  );

  if (!data)
    return (
      <section className="catalog screen" aria-busy={query.isLoading}>
        <Breadcrumbs items={[rootCrumb()]} />
        {query.isLoading ? (
          <p role="status">{tr("Загрузка…", "Loading…")}</p>
        ) : (
          <div role="alert">
            <h1>
              {notFound
                ? tr("Такой страницы в каталоге нет", "No such page in the catalog")
                : tr("Не удалось загрузить каталог", "Could not load the catalog")}
            </h1>
            {notFound ? null : (
              <Button variant="secondary" onClick={() => void query.refetch()}>
                {tr("Повторить", "Retry")}
              </Button>
            )}
          </div>
        )}
      </section>
    );

  return (
    <section className="catalog screen">
      <Breadcrumbs items={crumbs(data).slice(0, -1)} />
      <header>
        <h1>{heading(data)}</h1>
        <p className="catalog__total">
          {data.count}{" "}
          {plural(
            data.count,
            ["произведение", "произведения", "произведений"],
            ["title", "titles"],
          )}
        </p>
      </header>
      {data.genres.length ? (
        <nav aria-label={tr("Жанры", "Genres")}>
          <ul className="catalog__genres">
            <li>
              <Link
                to={catalogPath(data.type)}
                aria-current={data.genre ? undefined : "true"}
              >
                {tr("Все", "All")}
              </Link>
            </li>
            {data.genres.map((genre) => (
              <li key={genre.slug}>
                <Link
                  to={catalogPath(data.type, genre.slug)}
                  aria-current={genre.slug === data.genre?.slug ? "true" : undefined}
                >
                  {genreLabel(genre.genre)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
      <ul className="catalog__works">
        {data.items.map((work) => (
          <li key={work.id}>
            <WorkCard work={work} />
          </li>
        ))}
      </ul>
      {data.pages > 1 ? <Pagination data={data} /> : null}
    </section>
  );
}

function WorkCard({ work }: { work: CatalogWork }) {
  return (
    <Link className="catalog__work" to={mediaObjectPath(work)}>
      <MediaPoster
        className="catalog__poster"
        title={work.title}
        posterUrl={work.posterUrl}
      />
      <span className="catalog__work-title">{work.title}</span>
      <span className="catalog__work-meta">
        {work.releaseYear ? <span>{work.releaseYear}</span> : null}
        {work.rating ? (
          <span
            className="catalog__work-rating"
            aria-label={tr(`Оценка ${work.rating}`, `Rated ${work.rating}`)}
          >
            ★ {work.rating.toFixed(1)}
          </span>
        ) : null}
      </span>
    </Link>
  );
}

function Pagination({ data }: { data: CatalogPage }) {
  const to = (page: number) => catalogPath(data.type, data.genre?.slug, page);
  return (
    <nav className="catalog__pages" aria-label={tr("Страницы", "Pages")}>
      {data.page > 1 ? (
        <Link
          to={to(data.page - 1)}
          rel="prev"
          aria-label={tr("Предыдущая страница", "Previous page")}
        >
          ←
        </Link>
      ) : null}
      {paginationItems(data.page, data.pages).map((item) =>
        typeof item === "number" ? (
          <Link
            key={item}
            to={to(item)}
            aria-label={tr(`Страница ${item}`, `Page ${item}`)}
            aria-current={item === data.page ? "page" : undefined}
          >
            {item}
          </Link>
        ) : (
          <span key={item} aria-hidden>
            …
          </span>
        ),
      )}
      {data.page < data.pages ? (
        <Link
          to={to(data.page + 1)}
          rel="next"
          aria-label={tr("Следующая страница", "Next page")}
        >
          →
        </Link>
      ) : null}
    </nav>
  );
}

function rootCrumb(): Crumb {
  return { label: tr("Каталог", "Catalog"), to: catalogPath() };
}

function crumbs({ type, genre }: CatalogPage): Crumb[] {
  return [
    rootCrumb(),
    { label: mediaTypePluralLabel(type), to: catalogPath(type) },
    ...(genre
      ? [{ label: genreLabel(genre.genre), to: catalogPath(type, genre.slug) }]
      : []),
  ];
}

function heading({ type, genre }: CatalogPage): string {
  const types = mediaTypePluralLabel(type);
  if (!genre) return types;
  const name = genreLabel(genre.genre);
  return tr(`${types} в жанре «${name}»`, `${types}: ${name}`);
}

function sectionMeta(data: CatalogPage): PageMeta {
  const name = heading(data);
  const base = data.genre ? name : `${name} — ${tr("каталог", "catalog")}`;
  const pageSuffix = data.page > 1 ? ` — ${tr("страница", "page")} ${data.page}` : "";
  const examples = data.items.slice(0, 3).map((work) => work.title);
  return {
    path: catalogPath(data.type, data.genre?.slug, data.page),
    title: base + pageSuffix,
    description: truncateMeta(
      `${name}: ${examples.join(", ")}${tr(" и другие", " and more")}. ${tr(
        "Описания, оценки и отзывы в каталоге Review Hub",
        "Descriptions, ratings and reviews in the Review Hub catalog",
      )}${pageSuffix}.`,
    ),
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: crumbs(data).map((crumb, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: crumb.label,
        item: new URL(localizedPath(crumb.to, getLocale()), appConfig.siteUrl).toString(),
      })),
    },
  };
}
