import { Node, type Editor } from "@tiptap/core";
import { sanitizeReviewBody } from "../../shared/lib/reviewBody.ts";
import type { ReviewPhoto } from "../../shared/lib/reviewHtml.ts";

/** Photos stand only between top-level blocks: review-api refuses them inside other tags. */
export const PhotoDocument = Node.create({
  name: "doc",
  topNode: true,
  content: "(block | photo)+",
});

const size = (name: "width" | "height") => ({
  default: null,
  parseHTML: (element: HTMLElement) => Number(element.getAttribute(name)),
});

export const PhotoNode = Node.create({
  name: "photo",
  group: "photo",
  atom: true,
  draggable: true,
  addAttributes: () => ({
    src: { default: null },
    width: size("width"),
    height: size("height"),
    spoiler: {
      default: false,
      parseHTML: (element: HTMLElement) =>
        element.getAttribute("data-spoiler") === "true",
      renderHTML: ({ spoiler }: { spoiler?: boolean }) =>
        spoiler ? { "data-spoiler": "true" } : {},
    },
  }),
  parseHTML: () => [{ tag: "img[src]" }],
  renderHTML: ({ HTMLAttributes }) => ["img", HTMLAttributes],
});

/** Puts a photo after the block with the cursor, which stays where the person writes. */
export function insertPhoto(editor: Editor, photo: ReviewPhoto) {
  editor.commands.command(({ tr, state }) => {
    const { $to } = state.selection;
    const emptyBlock = $to.depth === 1 && $to.parent.content.size === 0;
    const pos = $to.depth === 0 ? $to.pos : emptyBlock ? $to.before(1) : $to.after(1);
    const { photo: photoType, paragraph } = state.schema.nodes;
    const atEnd = pos === state.doc.content.size;
    tr.insert(pos, [photoType.create(photo), ...(atEnd ? [paragraph.create()] : [])]);
    return true;
  });
}

/** Keeps formatting and the photos in `known`: others are not files of this review. */
export function cleanPastedHtml(html: string, known: ReadonlySet<string>): string {
  const parse = (value: string) => new DOMParser().parseFromString(value, "text/html");
  const spoilers = new Set(
    [...parse(html).querySelectorAll('img[data-spoiler="true"]')].map((image) =>
      image.getAttribute("src"),
    ),
  );
  const { body } = parse(sanitizeReviewBody(html));
  for (const image of body.querySelectorAll("img")) {
    const src = image.getAttribute("src") ?? "";
    if (!known.has(src)) image.remove();
    else if (spoilers.has(src)) image.setAttribute("data-spoiler", "true");
  }
  return body.innerHTML;
}
