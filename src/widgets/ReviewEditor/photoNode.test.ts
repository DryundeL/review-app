import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { SpoilerMark } from "./spoilerMark.ts";

const dom = new JSDOM("");
Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  DOMParser: dom.window.DOMParser,
});
const { bodyToEditorDoc, editorDocToBody } = await import("./serialize.ts");
const { cleanPastedHtml, insertPhoto, PhotoDocument, PhotoNode } =
  await import("./photoNode.ts");

const src = (n: number) => `/storage/images/${n}1111111-1111-4111-8111-111111111111.webp`;
const img = (n: number) => `<img src="${src(n)}" width="640" height="360">`;
const photo = { src: src(9), width: 640, height: 360 };

function withEditor(body: string, run: (editor: Editor, saved: () => string) => void) {
  const editor = new Editor({
    extensions: [
      StarterKit.configure({ document: false, heading: { levels: [3] } }),
      PhotoDocument,
      PhotoNode,
      SpoilerMark,
    ],
    content: bodyToEditorDoc(body),
  });
  try {
    run(editor, () => editorDocToBody(editor.getJSON()));
  } finally {
    editor.destroy();
  }
}

/** Puts the cursor into the first text that contains `text`. */
function placeCursor(editor: Editor, text: string) {
  editor.state.doc.descendants((node, pos) => {
    if (node.isText && node.text?.includes(text))
      editor.commands.setTextSelection(pos + 1);
  });
}

test("photos survive opening and saving without any difference", () => {
  for (const body of [
    `<p>a</p>${img(1)}<p>b</p>||${img(2)}||<p>||c||</p>`,
    `${img(1)}${img(2)}<p>a</p>`,
    img(1),
    `||${img(1)}||`,
  ])
    withEditor(body, (_, saved) => assert.equal(saved(), body));
});

test("a photo goes between top-level blocks and keeps the cursor in the text", () => {
  for (const [body, cursor, expected] of [
    ["<p>ab</p><p>cd</p>", "ab", `<p>ab</p>${img(9)}<p>cd</p>`],
    ["<p>ab</p>", "ab", `<p>ab</p>${img(9)}<p></p>`],
    [
      "<ul><li><p>ab</p></li><li><p>cd</p></li></ul><p>e</p>",
      "ab",
      `<ul><li><p>ab</p></li><li><p>cd</p></li></ul>${img(9)}<p>e</p>`,
    ],
    [
      "<blockquote><p>ab</p></blockquote><p>e</p>",
      "ab",
      `<blockquote><p>ab</p></blockquote>${img(9)}<p>e</p>`,
    ],
  ])
    withEditor(body, (editor, saved) => {
      placeCursor(editor, cursor);
      insertPhoto(editor, photo);
      assert.equal(saved(), expected);
      // A selected photo would be replaced by the next typed letter.
      editor.commands.insertContent("X");
      assert.match(saved(), /aXb/);
      assert.ok(saved().includes(img(9)));
    });
});

test("in an empty paragraph the photo stands before it, so writing goes on below", () => {
  withEditor("", (editor, saved) => {
    insertPhoto(editor, photo);
    assert.equal(saved(), `${img(9)}<p></p>`);
    editor.commands.insertContent("X");
    assert.equal(saved(), `${img(9)}<p>X</p>`);
  });
});

test("a photo selected as a whole is followed by the new one", () => {
  withEditor(`${img(1)}<p>a</p>`, (editor, saved) => {
    editor.commands.setNodeSelection(0);
    insertPhoto(editor, photo);
    assert.equal(saved(), `${img(1)}${img(9)}<p>a</p>`);
  });
});

test("only photos of this review are pasted, with their spoiler", () => {
  const known = new Set([src(1), src(2)]);
  const pasted = cleanPastedHtml(
    `<p onclick="a()">x</p><img src="${src(1)}" width="640" height="360" onerror="a()">` +
      `<img src="${src(2)}" width="640" height="360" data-spoiler="true">${img(3)}<img src="https://evil.example/a.png" width="1" height="1">`,
    known,
  );
  assert.equal(
    pasted,
    `<p>x</p>${img(1)}${img(2).replace(">", ' data-spoiler="true">')}`,
  );
});
