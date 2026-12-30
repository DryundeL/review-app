import {
  isHtmlBody,
  sanitizeReviewBody,
  spoilerEditorHtml,
} from "../../shared/lib/reviewBody.ts";
import type { JSONContent } from "@tiptap/core";
import { toReviewPhoto } from "../../shared/lib/reviewHtml.ts";
import { parseSpoilerText } from "../../shared/lib/spoilerText.ts";

const tags: Record<string, string> = {
  paragraph: "p",
  heading: "h3",
  blockquote: "blockquote",
  codeBlock: "pre",
  code: "code",
  underline: "u",
  bulletList: "ul",
  orderedList: "ol",
  listItem: "li",
  bold: "strong",
  italic: "em",
  strike: "s",
};

/** The same entities as review-api writes: a difference would reload the text and move the cursor. */
function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&#34;")
    .replace(/'/g, "&#39;");
}

export function editorDocToBody(doc: JSONContent | null | undefined): string {
  if (!doc || !hasContent(doc)) return "";
  return serializeNode(doc);
}

function hasContent(node: JSONContent): boolean {
  return (
    node.type === "photo" ||
    Boolean(node.text?.length) ||
    (node.content ?? []).some(hasContent)
  );
}

/** The exact form review-api stores, so a saved text comes back without a difference. */
function serializePhoto({ src, width, height, spoiler } = {} as Record<string, unknown>) {
  const photo = toReviewPhoto(String(src), String(width), String(height));
  if (!photo) return "";
  const html = `<img src="${photo.src}" width="${photo.width}" height="${photo.height}">`;
  return spoiler ? `||${html}||` : html;
}

function serializeNode(node: JSONContent): string {
  if (node.type === "text") {
    let text = escapeHtml(node.text ?? "");
    for (const mark of node.marks ?? []) {
      if (mark.type === "spoiler") text = `||${text}||`;
      else if (tags[mark.type]) text = `<${tags[mark.type]}>${text}</${tags[mark.type]}>`;
    }
    return text;
  }
  if (node.type === "photo") return serializePhoto(node.attrs);
  if (node.type === "hardBreak") return "<br>";
  const content = (node.content ?? []).map(serializeNode).join("");
  if (node.type === "doc") return content;
  const tag = tags[node.type ?? ""];
  return tag ? `<${tag}>${content}</${tag}>` : "";
}

export function bodyToEditorDoc(body: string): JSONContent | string {
  if (isHtmlBody(body)) return spoilerEditorHtml(sanitizeReviewBody(body));
  const lines = body.length === 0 ? [""] : body.split("\n");
  return {
    type: "doc",
    content: lines.map((line) => ({
      type: "paragraph",
      content: lineToInline(line),
    })),
  };
}

function lineToInline(line: string): JSONContent[] {
  const segments = parseSpoilerText(line);
  const nodes: JSONContent[] = [];

  for (const segment of segments) {
    if (segment.text.length === 0) continue;
    if (segment.kind === "spoiler") {
      nodes.push({
        type: "text",
        text: segment.text,
        marks: [{ type: "spoiler" }],
      });
    } else {
      nodes.push({ type: "text", text: segment.text });
    }
  }

  return nodes;
}
