import DOMPurify from "dompurify";
import { PHOTO_CHAR, REVIEW_BODY_TAGS, toReviewPhoto } from "./reviewHtml.ts";

// Редактор и проверки черновика работают только в браузере: DOMPurify и DOMParser
// берут его DOM. SSR тело отзыва разбирает без DOM — см. reviewHtml.ts.
export { isHtmlBody, REVIEW_BODY_TAGS } from "./reviewHtml.ts";

function parseReviewHtml(value: string): Document {
  return new DOMParser().parseFromString(value, "text/html");
}

export const MAX_REVIEW_BODY = 20_000;
export const MAX_ULTIMATE_REVIEW_BODY = 50_000;
export const MAX_REVIEW_PHOTOS = 10;

export function unicodeLength(value: string): number {
  return Array.from(value).length;
}

const PHOTO_ATTRIBUTES = ["src", "width", "height"];

/** Formatting without attributes and uploaded photos: no other URLs, styles, handlers or media. */
export function sanitizeReviewBody(value: string): string {
  const root = DOMPurify.sanitize(value, {
    ALLOWED_TAGS: [...REVIEW_BODY_TAGS, "img"],
    ALLOWED_ATTR: PHOTO_ATTRIBUTES,
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
    RETURN_DOM: true,
  }) as HTMLElement;
  // DOMPurify lets data: URLs through on img, so the address is checked here.
  for (const element of root.querySelectorAll("*")) {
    const [src, width, height] = PHOTO_ATTRIBUTES.map((name) =>
      element.getAttribute(name),
    );
    for (const { name } of [...element.attributes]) element.removeAttribute(name);
    if (element.localName !== "img") continue;
    const photo = toReviewPhoto(src, width, height);
    if (!photo) {
      element.remove();
      continue;
    }
    element.setAttribute("src", photo.src);
    element.setAttribute("width", String(photo.width));
    element.setAttribute("height", String(photo.height));
  }
  return root.innerHTML;
}

export function reviewBodyText(value: string): string {
  const fragment = DOMPurify.sanitize(value, {
    ALLOWED_TAGS: [],
    ALLOWED_ATTR: [],
    RETURN_DOM_FRAGMENT: true,
  });
  return (fragment?.textContent ?? "").replace(/[\r\n]/g, "");
}

export function bodyHasText(value: string): boolean {
  // Spoiler marks around a photo are not text; the server counts the same way.
  return reviewBodyText(value).replaceAll("||", "").trim().length > 0;
}

/** Internal editor/rendering markup only; API serialization emits || delimiters. */
export function spoilerEditorHtml(body: string): string {
  // ||photo|| is one unit, as in parseReviewBodyHtml.
  const doc = parseReviewHtml(
    body.replace(/\|\|(<img [^>]*)>\|\|/g, '$1 data-spoiler="true">'),
  );
  const walker = doc.createTreeWalker(doc.body, 5);
  const nodes: (Text | Element)[] = [];
  while (walker.nextNode()) {
    const node = walker.currentNode as Text | Element;
    if (node.nodeType === 3 || (node as Element).localName === "img") nodes.push(node);
  }
  const text = nodes.map((node) => ("data" in node ? node.data : PHOTO_CHAR)).join("");
  const ranges: [number, number][] = [];
  const pattern = /\|\|([\s\S]*?)\|\|/g;
  for (const match of text.matchAll(pattern))
    ranges.push([match.index!, match.index! + match[0].length]);
  let offset = 0;
  let rangeIndex = 0;
  for (const node of nodes) {
    if (!("data" in node)) {
      const pos = offset++;
      if (ranges.some(([start, end]) => pos > start && pos < end))
        node.setAttribute("data-spoiler", "true");
      continue;
    }
    const fragment = doc.createDocumentFragment();
    let plain = "";
    let secret = "";
    const flush = () => {
      if (plain) fragment.append(doc.createTextNode(plain));
      if (secret) {
        const span = doc.createElement("span");
        span.setAttribute("data-spoiler", "true");
        span.textContent = secret;
        fragment.append(span);
      }
      plain = "";
      secret = "";
    };
    for (let i = 0; i < node.data.length; i++) {
      const pos = offset + i;
      while (ranges[rangeIndex] && pos >= ranges[rangeIndex][1]) rangeIndex++;
      const candidate = ranges[rangeIndex];
      const range = candidate && pos >= candidate[0] ? candidate : undefined;
      if (range && (pos < range[0] + 2 || pos >= range[1] - 2)) continue;
      if (range) {
        if (plain) flush();
        secret += node.data[i];
      } else {
        if (secret) flush();
        plain += node.data[i];
      }
    }
    flush();
    offset += node.data.length;
    node.replaceWith(fragment);
  }
  return doc.body.innerHTML;
}
