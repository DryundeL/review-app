import Placeholder from "@tiptap/extension-placeholder";
import { EditorContent, ReactNodeViewRenderer, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  compressImage,
  MAX_IMAGE_BYTES,
  uploadErrorMessage,
  uploadImage,
} from "@/features/upload-media";
import { MAX_REVIEW_BODY, MAX_REVIEW_PHOTOS } from "@/shared/lib/reviewBody";
import { reviewPhotos } from "@/shared/lib/reviewHtml";
import { Button } from "@/shared/ui";
import { cleanPastedHtml, insertPhoto, PhotoDocument, PhotoNode } from "./photoNode";
import { PhotoCheckContext } from "./photoCheck";
import { PhotoView } from "./PhotoView";
import { bodyToEditorDoc, editorDocToBody } from "./serialize";
import { UnderlineMark } from "./underlineMark";
import { SpoilerMark } from "./spoilerMark";
import "./ReviewEditor.css";
import { tr } from "@/shared/i18n";

const MAX_BODY = MAX_REVIEW_BODY;

const EditorPhotoNode = PhotoNode.extend({
  addNodeView: () => ReactNodeViewRenderer(PhotoView),
});

type ReviewEditorProps = {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  /** Characters of the text in `value`, counted by the page, which needs the number too. */
  length: number;
  maxLength?: number;
  canAddPhotos: boolean;
  /** The server refused the text because one of its photos is gone. */
  photoMissing: boolean;
  /** The photo button was pressed without the right to add photos. */
  onPhotoRefused: () => void;
  onUploadingChange: (uploading: boolean) => void;
};

export function ReviewEditor({
  value,
  onChange,
  placeholder,
  disabled = false,
  length,
  maxLength = MAX_BODY,
  canAddPhotos,
  photoMissing,
  onPhotoRefused,
  onUploadingChange,
}: ReviewEditorProps) {
  const countId = useId();
  const photos = useMemo(() => reviewPhotos(value), [value]);
  // Photos that may be pasted: cut from this text or uploaded for it.
  const [knownPhotos] = useState(() => new Set(photos.map(({ src }) => src)));
  const fileRef = useRef<HTMLInputElement>(null);
  const uploadRef = useRef<AbortController | null>(null);
  const [uploading, setUploading] = useState(false);
  const [photoNote, setPhotoNote] = useState("");
  useEffect(() => () => uploadRef.current?.abort(), []);
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [3] },
        horizontalRule: false,
        document: false,
      }),
      PhotoDocument,
      EditorPhotoNode,
      SpoilerMark,
      UnderlineMark,
      Placeholder.configure({
        placeholder: placeholder ?? tr("Начните писать...", "Start writing..."),
      }),
    ],
    content: bodyToEditorDoc(value),
    editable: !disabled,
    onUpdate: ({ editor: current }) => {
      onChange(editorDocToBody(current.getJSON()));
    },
    editorProps: {
      transformPastedHTML: (html) => cleanPastedHtml(html, knownPhotos),
      attributes: {
        class: "review-editor__canvas",
        "aria-label": tr("Текст обзора", "Review text"),
        "aria-multiline": "true",
        "aria-describedby": countId,
      },
    },
  });

  useEffect(() => {
    if (!editor) return;
    const current = editorDocToBody(editor.getJSON());
    if (current === value) return;
    editor.commands.setContent(bodyToEditorDoc(value), false);
  }, [editor, value]);

  useEffect(() => {
    editor?.setEditable(!disabled, false);
  }, [disabled, editor]);

  async function addPhoto(file: File) {
    if (!editor) return;
    const controller = new AbortController();
    const { signal } = controller;
    uploadRef.current = controller;
    const busy = (value: boolean) => {
      setUploading(value);
      onUploadingChange(value);
    };
    setPhotoNote("");
    busy(true);
    try {
      const compressed = await compressImage(file, MAX_IMAGE_BYTES, true);
      signal.throwIfAborted();
      const { url: src, width, height } = await uploadImage(compressed, signal);
      if (signal.aborted) return;
      knownPhotos.add(src);
      insertPhoto(editor, { src, width, height });
    } catch (error) {
      if (!signal.aborted) setPhotoNote(uploadErrorMessage(error));
    } finally {
      if (!signal.aborted) busy(false);
    }
  }

  const tooManyPhotos = tr(
    `Не больше ${MAX_REVIEW_PHOTOS} фото`,
    `No more than ${MAX_REVIEW_PHOTOS} photos`,
  );
  const photosFull = photos.length >= MAX_REVIEW_PHOTOS;
  const uploadingLabel = tr("Загружаем фото…", "Uploading the photo…");
  const photoLabel = uploading
    ? uploadingLabel
    : photosFull
      ? tooManyPhotos
      : tr("Фото", "Photo");
  const overLimit = length > maxLength || photos.length > MAX_REVIEW_PHOTOS;

  return (
    <div className="review-editor">
      <PhotoCheckContext.Provider value={photoMissing}>
        <EditorContent editor={editor} />
      </PhotoCheckContext.Provider>
      <div className="review-editor__footer">
        <div
          className="review-editor__toolbar"
          role="group"
          aria-label={tr("Форматирование", "Formatting")}
        >
          {(
            [
              [
                "heading",
                tr("Раздел", "Section"),
                () => editor?.chain().focus().toggleHeading({ level: 3 }).run(),
              ],
              [
                "blockquote",
                tr("Цитата", "Quote"),
                () => editor?.chain().focus().toggleBlockquote().run(),
              ],
              [
                "bold",
                tr("Жирный", "Bold"),
                () => editor?.chain().focus().toggleBold().run(),
              ],
              [
                "italic",
                tr("Курсив", "Italic"),
                () => editor?.chain().focus().toggleItalic().run(),
              ],
              [
                "strike",
                tr("Зачёркнутый", "Strikethrough"),
                () => editor?.chain().focus().toggleStrike().run(),
              ],
              [
                "bulletList",
                tr("Список", "Bulleted list"),
                () => editor?.chain().focus().toggleBulletList().run(),
              ],
              [
                "orderedList",
                tr("Нумерация", "Numbered list"),
                () => editor?.chain().focus().toggleOrderedList().run(),
              ],
            ] as const
          ).map(([name, label, action]) => (
            <Button
              key={name}
              type="button"
              variant="secondary"
              className="review-editor__tool"
              disabled={!editor || disabled}
              aria-pressed={editor?.isActive(name) ?? false}
              aria-label={label}
              title={label}
              onPointerDown={(event) => event.preventDefault()}
              onClick={action}
            >
              <ToolIcon name={name} />
            </Button>
          ))}
          <Button
            type="button"
            variant="secondary"
            className="review-editor__tool"
            disabled={!editor || disabled}
            aria-pressed={editor?.isActive("spoiler") ?? false}
            aria-label={tr("Спойлер", "Spoiler")}
            title={tr("Спойлер", "Spoiler")}
            onPointerDown={(event) => event.preventDefault()}
            onClick={() => editor?.chain().focus().toggleSpoiler().run()}
          >
            <ToolIcon name="spoiler" />
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="review-editor__tool"
            disabled={!editor || disabled || uploading}
            aria-label={photoLabel}
            title={photoLabel}
            onPointerDown={(event) => event.preventDefault()}
            onClick={() => {
              if (!canAddPhotos) onPhotoRefused();
              else if (photosFull) setPhotoNote(tooManyPhotos);
              else fileRef.current?.click();
            }}
          >
            <ToolIcon name="photo" />
          </Button>
          <input
            ref={fileRef}
            type="file"
            hidden
            accept="image/jpeg,image/png,image/webp"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void addPhoto(file);
            }}
          />
        </div>
        <span
          id={countId}
          className={
            overLimit
              ? "review-editor__count review-editor__count--bad"
              : "review-editor__count"
          }
        >
          {photos.length > 0
            ? `${tr("Фото", "Photos")} ${photos.length}/${MAX_REVIEW_PHOTOS} · `
            : null}
          {length}/{maxLength}
        </span>
      </div>
      <p role="status" className="review-editor__note">
        {uploading ? uploadingLabel : photoNote}
      </p>
    </div>
  );
}

function ToolIcon({ name }: { name: string }) {
  const paths: Record<string, React.ReactNode> = {
    heading: <path d="M4 4v16M16 4v16M4 12h12M20 14v6" />,
    blockquote: <path d="M4 7h6v6H4V7m10 0h6v6h-6V7M10 13l-3 5m13-5-3 5" />,
    bold: <path d="M6 4h7a4 4 0 0 1 0 8H6m0 0h8a4 4 0 0 1 0 8H6V4" />,
    italic: <path d="M10 4h10M4 20h10M14 4 10 20" />,
    strike: (
      <>
        <path d="M18 6c-2-3-11-3-11 2 0 2 2 3 5 4m-6 6c2 3 11 3 11-2 0-1-1-2-2-2M3 12h18" />
      </>
    ),
    bulletList: (
      <>
        <path d="M9 6h12M9 12h12M9 18h12" />
        <path d="M3 6h1M3 12h1M3 18h1" />
      </>
    ),
    orderedList: (
      <>
        <path d="M10 6h11M10 12h11M10 18h11M3 3h1v6M2 13c0-3 5-3 4 0l-4 6h4" />
      </>
    ),
    photo: (
      <>
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <path d="m4 18 5-5 3 3 4-4 5 5M8.5 8.5h.01" />
      </>
    ),
    spoiler: (
      <>
        <path d="m3 3 18 18M10 5c5-1 9 3 12 7a19 19 0 0 1-4 4M6 6a22 22 0 0 0-5 6c4 6 10 9 16 6M10 10a3 3 0 0 0 4 4" />
      </>
    ),
  };
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}
