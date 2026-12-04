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
      <Feed />
    </>
  );
}
