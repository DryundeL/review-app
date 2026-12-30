/**
 * Тело отзыва без DOM: работает одинаково на сервере (SSR) и в браузере.
 *
 * Понимает только формат, который сохраняет review-api (parseBody в домене reviews):
 * теги из REVIEW_BODY_TAGS без атрибутов, текст с экранированными `<>&'"` и фото —
 * `<img>` ровно с src загруженного файла, width и height.
 * Всё остальное — атрибут, чужой тег, комментарий, лишняя угловая скобка — не
 * разбирается: parseReviewBodyHtml возвращает null, и тело выводится как текст.
 * Результат — дерево данных, из которого React строит элементы; сырой HTML в
 * страницу не попадает.
 */

export const MAX_REVIEW_BODY = 20_000;
export const MAX_ULTIMATE_REVIEW_BODY = 50_000;

export const REVIEW_BODY_TAGS = [
  "p",
  "br",
  "strong",
  "b",
  "em",
  "i",
  "s",
  "u",
  "blockquote",
  "pre",
  "code",
  "h3",
  "ul",
  "ol",
  "li",
  "span",
] as const;

export type ReviewBodyTag = (typeof REVIEW_BODY_TAGS)[number];

export type ReviewPhoto = { src: string; width: number; height: number };

export type ReviewHtmlNode =
  | { kind: "text"; text: string }
  | { kind: "photo"; photo: ReviewPhoto; spoiler: boolean }
  | { kind: "spoiler"; text: string }
  | { kind: "element"; tag: ReviewBodyTag; children: ReviewHtmlNode[] };

type ElementNode = Extract<ReviewHtmlNode, { kind: "element" }>;

const ALLOWED = new Set<string>(REVIEW_BODY_TAGS);
const TAG_RE = /<(\/?)([a-z0-9]+)(\s*\/)?>/y;
const PHOTO_RE = /<img src="([^"]*)" width="([^"]*)" height="([^"]*)">/y;
// ||photo|| is read as one unit, so that stray marks in the text do not take its marks.
const SPOILER_PHOTO_RE = new RegExp(`\\|\\|${PHOTO_RE.source}\\|\\|`, "y");
const PHOTO_SRC_RE =
  /^\/storage\/images\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(?:jpg|png|webp)$/;
const MAX_PHOTO_SIDE = 4096;
const ENTITY_RE = /&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]+));/gi;
const NAMED: Record<string, string> = {
  lt: "<",
  gt: ">",
  amp: "&",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

/** A photo of a review: only an uploaded file with its real size, as review-api writes it. */
export function toReviewPhoto(
  src: string | null,
  width: string | null,
  height: string | null,
): ReviewPhoto | null {
  const side = (value: string | null) =>
    value && /^[1-9]\d{0,3}$/.test(value) && Number(value) <= MAX_PHOTO_SIDE
      ? Number(value)
      : null;
  const photo = { src: src ?? "", width: side(width), height: side(height) };
  return PHOTO_SRC_RE.test(photo.src) && photo.width && photo.height
    ? { src: photo.src, width: photo.width, height: photo.height }
    : null;
}

/** Похоже ли тело на HTML (иначе это старый текст с ||спойлерами||). */
export function isHtmlBody(value: string): boolean {
  return /<\/?[a-z][^>]*>|&(?:#[0-9]+|#x[0-9a-f]+|[a-z][a-z0-9]+);/i.test(value);
}

function decodeEntities(value: string): string {
  return value.replace(ENTITY_RE, (match, dec?: string, hex?: string, name?: string) => {
    if (name !== undefined) return NAMED[name.toLowerCase()] ?? match;
    const code = dec !== undefined ? Number(dec) : parseInt(hex ?? "", 16);
    const valid = code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff);
    return valid ? String.fromCodePoint(code) : match;
  });
}

/** Stands for a photo in the joined text where spoiler marks are looked for. */
export const PHOTO_CHAR = "\uFFFC";

/** Дерево тела отзыва или null, если это не формат review-api. */
export function parseReviewBodyHtml(value: string): ReviewHtmlNode[] | null {
  const root: ReviewHtmlNode[] = [];
  const stack: ElementNode[] = [];
  const children = () => (stack.length ? stack[stack.length - 1].children : root);
  let pos = 0;

  while (pos < value.length) {
    const lt = value.indexOf("<", pos);
    SPOILER_PHOTO_RE.lastIndex = Math.max(pos, lt - 2);
    const spoilerPhoto = lt === -1 ? null : SPOILER_PHOTO_RE.exec(value);
    const end = spoilerPhoto?.index ?? (lt === -1 ? value.length : lt);
    if (end > pos) {
      const raw = value.slice(pos, end);
      if (raw.includes(">")) return null;
      children().push({ kind: "text", text: decodeEntities(raw) });
      pos = end;
      continue;
    }

    PHOTO_RE.lastIndex = pos;
    const image = spoilerPhoto ?? PHOTO_RE.exec(value);
    if (image) {
      const photo = toReviewPhoto(image[1], image[2], image[3]);
      if (!photo) return null;
      children().push({ kind: "photo", photo, spoiler: spoilerPhoto !== null });
      pos += image[0].length;
      continue;
    }

    TAG_RE.lastIndex = pos;
    const match = TAG_RE.exec(value);
    if (!match) return null;
    const [whole, closing, name, selfClosing] = match;
    if (!ALLOWED.has(name) || (closing && selfClosing)) return null;
    pos += whole.length;
    const tag = name as ReviewBodyTag;

    if (tag === "br") {
      if (!closing) children().push({ kind: "element", tag, children: [] });
      continue;
    }
    if (closing) {
      // Как браузер: закрываем до совпадающего тега, лишний закрывающий пропускаем.
      const index = stack.map((node) => node.tag).lastIndexOf(tag);
      if (index !== -1) stack.length = index;
      continue;
    }
    const node: ElementNode = { kind: "element", tag, children: [] };
    children().push(node);
    if (!selfClosing) stack.push(node);
  }
  return root;
}

/**
 * Помечает спойлеры ||…||. Разделители могут стоять в разных текстовых узлах:
 * текст между ними прячется в каждом узле отдельно, разделители убираются.
 * Фото занимает в тексте один символ, иначе ||фото|| читалось бы как пустой спойлер.
 */
export function withSpoilers(nodes: ReviewHtmlNode[]): ReviewHtmlNode[] {
  const texts: string[] = [];
  (function collect(list: ReviewHtmlNode[]) {
    for (const node of list) {
      if (node.kind === "text") texts.push(node.text);
      else if (node.kind === "photo") texts.push(PHOTO_CHAR);
      else if (node.kind === "element") collect(node.children);
    }
  })(nodes);
  const full = texts.join("");
  const ranges: [number, number][] = [];
  for (const match of full.matchAll(/\|\|([\s\S]*?)\|\|/g))
    ranges.push([match.index, match.index + match[0].length]);
  if (ranges.length === 0) return nodes;

  let offset = 0;
  let rangeIndex = 0;
  function split(value: string): ReviewHtmlNode[] {
    const out: ReviewHtmlNode[] = [];
    let plain = "";
    let secret = "";
    const flush = () => {
      if (plain) out.push({ kind: "text", text: plain });
      if (secret) out.push({ kind: "spoiler", text: secret });
      plain = "";
      secret = "";
    };
    for (let i = 0; i < value.length; i++) {
      const at = offset + i;
      while (ranges[rangeIndex] && at >= ranges[rangeIndex][1]) rangeIndex++;
      const range = ranges[rangeIndex];
      const inside = range !== undefined && at >= range[0];
      if (inside && (at < range[0] + 2 || at >= range[1] - 2)) continue;
      if (inside) {
        if (plain) flush();
        secret += value[i];
      } else {
        if (secret) flush();
        plain += value[i];
      }
    }
    flush();
    offset += value.length;
    return out;
  }
  function walk(list: ReviewHtmlNode[]): ReviewHtmlNode[] {
    return list.flatMap((node): ReviewHtmlNode[] => {
      if (node.kind === "text") return split(node.text);
      if (node.kind === "photo") {
        const at = offset++;
        return [
          {
            ...node,
            spoiler:
              node.spoiler || ranges.some(([start, end]) => at > start && at < end),
          },
        ];
      }
      if (node.kind === "element") return [{ ...node, children: walk(node.children) }];
      return [node];
    });
  }
  return walk(nodes);
}

const BLOCK_TAGS = new Set<string>([
  "p",
  "br",
  "blockquote",
  "pre",
  "h3",
  "ul",
  "ol",
  "li",
]);

/**
 * Видимый без клика текст отзыва для мета-описаний и разметки поисковиков:
 * без тегов и без спойлеров ||…||, пробелы схлопнуты. Работает без DOM.
 */
export function reviewVisibleText(body: string): string {
  const tree = isHtmlBody(body) ? parseReviewBodyHtml(body) : null;
  const nodes = tree ? withSpoilers(tree) : withSpoilers([{ kind: "text", text: body }]);
  const parts: string[] = [];
  (function collect(list: ReviewHtmlNode[]) {
    for (const node of list) {
      if (node.kind === "text") parts.push(node.text);
      else if (node.kind === "element") {
        const block = BLOCK_TAGS.has(node.tag);
        // Текст может стоять вне блоков: <h3>Плюсы</h3>Текст — без пробела слова склеятся.
        if (block) parts.push(" ");
        collect(node.children);
        if (block) parts.push(" ");
      }
    }
  })(nodes);
  return parts.join("").replace(/\s+/g, " ").trim();
}

/** Photos of a body in their order; a body in another format has none. */
export function reviewPhotos(body: string): ReviewPhoto[] {
  const photos: ReviewPhoto[] = [];
  (function collect(list: ReviewHtmlNode[]) {
    for (const node of list) {
      if (node.kind === "photo") photos.push(node.photo);
      else if (node.kind === "element") collect(node.children);
    }
  })(parseReviewBodyHtml(body) ?? []);
  return photos;
}
