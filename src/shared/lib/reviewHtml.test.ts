import assert from "node:assert/strict";
import { test } from "node:test";
import {
  parseReviewBodyHtml,
  reviewPhotos,
  reviewVisibleText,
  withSpoilers,
  type ReviewHtmlNode,
} from "./reviewHtml.ts";

const text = (value: string): ReviewHtmlNode => ({ kind: "text", text: value });
const el = (tag: string, ...children: ReviewHtmlNode[]): ReviewHtmlNode =>
  ({ kind: "element", tag, children }) as ReviewHtmlNode;

test("разбирает формат review-api: разрешённые теги без атрибутов", () => {
  assert.deepEqual(parseReviewBodyHtml("<h3>Итог</h3><p>Раз<br/>два</p>"), [
    el("h3", text("Итог")),
    el("p", text("Раз"), el("br"), text("два")),
  ]);
  assert.deepEqual(parseReviewBodyHtml("<ul><li><strong>a</strong></li></ul>"), [
    el("ul", el("li", el("strong", text("a")))),
  ]);
  assert.deepEqual(parseReviewBodyHtml("<p>x<br>y</p>"), [
    el("p", text("x"), el("br"), text("y")),
  ]);
});

test("декодирует сущности, которые экранирует review-api", () => {
  assert.deepEqual(
    parseReviewBodyHtml(
      "<p>&lt;script&gt; &amp; &#39;a&#39; &#34;b&#34; &quot;c&quot; &#x41;&nbsp;</p>",
    ),
    [el("p", text('<script> & \'a\' "b" "c" A '))],
  );
  // Неизвестная именованная сущность остаётся как есть — это просто текст.
  assert.deepEqual(parseReviewBodyHtml("<p>&copy;</p>"), [el("p", text("&copy;"))]);
});

test("любой атрибут, чужой тег, комментарий или лишняя скобка — null (выводим текстом)", () => {
  for (const value of [
    '<p onclick="x()">a</p>',
    "<p class=a>a</p>",
    '<img src=x onerror="alert(1)">',
    "<script>alert(1)</script>",
    "<svg><script>alert(1)</script></svg>",
    "<a href='javascript:alert(1)'>a</a>",
    "<!-- x --><p>a</p>",
    "<p>a < b</p>",
    "<p>a > b</p>",
    "<P>a</P>",
    "<p/ onclick=x>a</p>",
    "<style>p{}</style>",
  ]) {
    assert.equal(parseReviewBodyHtml(value), null, value);
  }
});

test("незакрытые теги закрываются в конце, лишний закрывающий пропускается", () => {
  assert.deepEqual(parseReviewBodyHtml("<p>a<strong>b"), [
    el("p", text("a"), el("strong", text("b"))),
  ]);
  assert.deepEqual(parseReviewBodyHtml("<p>a</em>b</p>"), [
    el("p", text("a"), text("b")),
  ]);
  assert.deepEqual(parseReviewBodyHtml("<p><em>a</p>b"), [
    el("p", el("em", text("a"))),
    text("b"),
  ]);
});

test("спойлеры ||…|| внутри текста становятся отдельными узлами без разделителей", () => {
  const tree = parseReviewBodyHtml("<p>до ||тайна|| после</p>");
  assert.ok(tree);
  assert.deepEqual(withSpoilers(tree), [
    el("p", text("до "), { kind: "spoiler", text: "тайна" }, text(" после")),
  ]);
});

test("спойлер через теги прячет текст в каждом из них", () => {
  const tree = parseReviewBodyHtml("<p>a ||b</p><p><em>c</em>|| d</p>");
  assert.ok(tree);
  assert.deepEqual(withSpoilers(tree), [
    el("p", text("a "), { kind: "spoiler", text: "b" }),
    el("p", el("em", { kind: "spoiler", text: "c" }), text(" d")),
  ]);
});

test("незакрытый спойлер остаётся текстом", () => {
  const tree = parseReviewBodyHtml("<p>a || b</p>");
  assert.ok(tree);
  assert.deepEqual(withSpoilers(tree), [el("p", text("a || b"))]);
});

test("reviewVisibleText: текст без тегов и спойлеров, блоки разделены пробелом", () => {
  assert.equal(
    reviewVisibleText(
      "<h3>Итог</h3><p>Финал: ||герой выживает|| и&nbsp;всё</p><p>&lt;b&gt;</p>",
    ),
    "Итог Финал: и всё <b>",
  );
  assert.equal(
    reviewVisibleText("Старый   текст ||секрет|| конец"),
    "Старый текст конец",
  );
  // Не формат review-api — тело остаётся текстом, теги не исполняются.
  assert.equal(
    reviewVisibleText('<img src=x onerror="a()">x'),
    '<img src=x onerror="a()">x',
  );
  assert.equal(
    reviewVisibleText("<h3>Плюсы</h3>Сюжет<h3>Минусы</h3>Нет"),
    "Плюсы Сюжет Минусы Нет",
  );
  assert.equal(reviewVisibleText(""), "");
});

const SRC = "/storage/images/11111111-1111-4111-8111-111111111111.webp";
const PHOTO = `<img src="${SRC}" width="640" height="480">`;
const photo = (spoiler: boolean): ReviewHtmlNode => ({
  kind: "photo",
  photo: { src: SRC, width: 640, height: 480 },
  spoiler,
});

test("a photo is accepted only in the exact form that review-api writes", () => {
  assert.deepEqual(parseReviewBodyHtml(`<p>a</p>${PHOTO}`), [
    el("p", text("a")),
    photo(false),
  ]);
  for (const bad of [
    '<img src="https://evil.example/a.png" width="1" height="1">',
    '<img src="/storage/../a.webp" width="1" height="1">',
    '<img src="/storage/shop/a.webp" width="1" height="1">',
    '<img src="javascript:alert(1)" width="1" height="1">',
    PHOTO.replace("<img", '<img onerror="x()"'),
    PHOTO.replace('width="640"', 'width="99999"'),
    PHOTO.replace('width="640"', 'width="0"'),
    PHOTO.replace(' width="640"', ""),
  ])
    assert.equal(parseReviewBodyHtml(bad), null, bad);
});

test("a photo between spoiler marks is a spoiler, its neighbours are not", () => {
  const tree = parseReviewBodyHtml(`${PHOTO}<p>a</p>||${PHOTO}||<p>b ||c||</p>${PHOTO}`);
  assert.ok(tree);
  assert.deepEqual(withSpoilers(tree), [
    photo(false),
    el("p", text("a")),
    photo(true),
    el("p", text("b "), { kind: "spoiler", text: "c" }),
    photo(false),
  ]);
});

test("stray marks in the text do not uncover a spoiler photo", () => {
  const spoilerPhotos = (body: string) => {
    const tree = parseReviewBodyHtml(body);
    assert.ok(tree);
    return withSpoilers(tree).flatMap((node) =>
      node.kind === "photo" ? [node.spoiler] : [],
    );
  };
  assert.deepEqual(spoilerPhotos(`<p>a || b</p>||${PHOTO}||`), [true]);
  assert.deepEqual(spoilerPhotos(`<p>a || b</p>||${PHOTO}||||${PHOTO}||${PHOTO}`), [
    true,
    true,
    false,
  ]);
  // Hidden words around an open photo do not hide it.
  assert.deepEqual(spoilerPhotos(`<p>||a||</p>${PHOTO}<p>||b||</p>`), [false]);
});

test("photos leave no trace in the visible text", () => {
  assert.equal(reviewVisibleText(`<p>a</p>||${PHOTO}||<p>b</p>${PHOTO}`), "a b");
});

test("reviewPhotos lists the photos of a body in order", () => {
  assert.deepEqual(
    reviewPhotos(`<p>a</p>${PHOTO}||${PHOTO}||`).map((item) => item.src),
    [SRC, SRC],
  );
  assert.deepEqual(reviewPhotos("<p>a</p>"), []);
  assert.deepEqual(reviewPhotos('<img src=x onerror="a()">'), []);
});
