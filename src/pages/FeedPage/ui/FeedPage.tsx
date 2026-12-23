import { Link } from "react-router-dom";
import { Feed } from "@/widgets/Feed";
import { tr } from "@/shared/i18n";

export function FeedPage() {
  return (
    <>
      <h1 className="sr-only">
        {tr(
          "Review Hub — обзоры аниме, манги, фильмов и сериалов",
          "Review Hub — reviews of anime, manga, movies and TV series",
        )}
      </h1>
      <Link className="catalog-link" to="/catalog">
        {tr("Каталог по типам и жанрам", "Browse the catalog by type and genre")}{" "}
        <span aria-hidden>→</span>
      </Link>
      <Feed />
    </>
  );
}
