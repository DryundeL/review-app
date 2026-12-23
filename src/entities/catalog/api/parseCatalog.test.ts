import assert from "node:assert/strict";
import { test } from "node:test";
import {
  parseCatalogGenresText,
  parseCatalogIndexText,
  parseCatalogPageText,
} from "./parseCatalog.ts";

const drama = { genre: "drama", slug: "drama", count: 12 };
const id = "11111111-1111-4111-8111-111111111111";
const page = {
  type: "movie",
  genre: drama,
  genres: [drama],
  count: 12,
  page: 1,
  pages: 1,
  items: [
    {
      id,
      type: "movie",
      title: "Матрица",
      posterUrl: "https://cdn.example.com/p.jpg",
      releaseYear: 1999,
      averageRating: 8.5,
    },
    { id, type: "movie", title: "Без данных", averageRating: null },
  ],
};
const text = JSON.stringify;

test("страница каталога разбирается, пустые поля пропускаются", () => {
  const parsed = parseCatalogPageText(text(page));
  assert.deepEqual(parsed.genre, drama);
  assert.equal(parsed.items[0]?.rating, 8.5);
  assert.deepEqual(parsed.items[1], { id, type: "movie", title: "Без данных" });
});

test("небезопасный постер отбрасывается, карточка остаётся", () => {
  const [first] = page.items;
  const parsed = parseCatalogPageText(
    text({ ...page, items: [{ ...first, posterUrl: "javascript:alert(1)" }] }),
  );
  assert.equal(parsed.items.length, 1);
  assert.equal(parsed.items[0]?.posterUrl, undefined);
});

test("неизвестный тип и негодный slug не ломают список и не становятся ссылкой", () => {
  const index = parseCatalogIndexText(
    text({
      types: [
        { type: "podcast", count: 1, genres: [] },
        { type: "movie", count: 5, genres: [drama, { ...drama, slug: "../settings" }] },
      ],
    }),
  );
  assert.deepEqual(index, [{ type: "movie", count: 5, genres: [drama] }]);
  assert.deepEqual(parseCatalogGenresText(text({ genres: [drama] })), [drama]);
});

test("чужой формат ответа — ошибка", () => {
  for (const bad of ["{", "null", "{}", text({ ...page, pages: 0 })])
    assert.throws(() => parseCatalogPageText(bad));
  assert.throws(() => parseCatalogIndexText("{}"));
});
