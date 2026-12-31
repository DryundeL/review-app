import { useEffect, useId, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import {
  createComment,
  updateComment,
  type CommentTarget,
  type RemoteComment,
} from "@/entities/review";
import { ApiError, profanityMessage } from "@/shared/api";
import { getPageScroller, getScrollRoot } from "@/shared/lib/pageScroll";
import { Button } from "@/shared/ui";
import { tr } from "@/shared/i18n";

type Props = {
  reviewId: string;
  target?: CommentTarget;
  parentId: string | null;
  replyTo?: string;
  canSubmit?: boolean;
  onCreated?: (comment: RemoteComment) => void;
  onCancel?: () => void;
  /** Режим правки: редактируется текст этого комментария. */
  editing?: RemoteComment;
  onEdited?: (comment: RemoteComment) => void;
  /** 403/404 при правке: редактор нужно закрыть, а ветку перезагрузить. */
  onEditRejected?: (error: ApiError) => void;
};

// Текст комментария попадает в редактор как JSON-документ из текстовых узлов,
// а не как HTML: так разметка в теле комментария остаётся обычным текстом.
function plainTextDoc(text: string) {
  return {
    type: "doc",
    content: text
      .split("\n")
      .map((line) =>
        line
          ? { type: "paragraph", content: [{ type: "text", text: line }] }
          : { type: "paragraph" },
      ),
  };
}

export function CommentComposer({
  reviewId,
  target = "reviews",
  parentId,
  replyTo,
  canSubmit = true,
  onCreated,
  onCancel,
  editing,
  onEdited,
  onEditRejected,
}: Props) {
  const [text, setText] = useState(editing?.body ?? "");
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    const viewport = window.visualViewport;
    const webApp = window.Telegram?.WebApp;
    const form = formRef.current;
    if (!form) return;
    let spacer: HTMLDivElement | null = null;
    let blurTimer: ReturnType<typeof setTimeout> | undefined;
    const clearSpacer = () => {
      spacer?.remove();
      spacer = null;
    };
    const revealComposer = () => {
      if (!form.contains(document.activeElement)) {
        clearSpacer();
        return;
      }
      const top = viewport?.offsetTop ?? 0;
      const telegramHeight = webApp?.viewportHeight;
      const height = Math.min(
        viewport?.height ?? window.innerHeight,
        telegramHeight && telegramHeight > 0 ? telegramHeight : window.innerHeight,
      );
      // WebViews may overlay the keyboard without shrinking the layout viewport.
      const coveredHeight = Math.max(0, window.innerHeight - height);
      if (coveredHeight > 0) {
        if (!spacer) {
          spacer = document.createElement("div");
          spacer.className = "comment-composer-keyboard-space";
          spacer.setAttribute("aria-hidden", "true");
          (getScrollRoot() ?? document.body).append(spacer);
        }
        spacer.style.height = `${coveredHeight}px`;
      } else {
        clearSpacer();
      }
      const bounds = form.getBoundingClientRect();
      const headerBottom =
        document.querySelector(".app-shell__header")?.getBoundingClientRect().bottom ?? 0;
      const visibleTop = Math.max(top, headerBottom);
      const overflow = bounds.bottom - (top + height) + 12;
      if (overflow > 0) {
        getPageScroller().scrollBy({
          top: Math.min(overflow, Math.max(0, bounds.top - visibleTop - 12)),
          behavior: "instant",
        });
      }
    };
    const onBlur = () => {
      clearTimeout(blurTimer);
      blurTimer = setTimeout(() => {
        if (!form.contains(document.activeElement)) clearSpacer();
      }, 0);
    };
    form.addEventListener("focusin", revealComposer);
    form.addEventListener("focusout", onBlur);
    window.addEventListener("resize", revealComposer);
    viewport?.addEventListener("resize", revealComposer);
    viewport?.addEventListener("scroll", revealComposer);
    webApp?.onEvent?.("viewportChanged", revealComposer);
    return () => {
      clearTimeout(blurTimer);
      clearSpacer();
      form.removeEventListener("focusin", revealComposer);
      form.removeEventListener("focusout", onBlur);
      window.removeEventListener("resize", revealComposer);
      viewport?.removeEventListener("resize", revealComposer);
      viewport?.removeEventListener("scroll", revealComposer);
      webApp?.offEvent?.("viewportChanged", revealComposer);
    };
  }, []);
  const countId = useId();
  const errorId = useId();
  const editor = useEditor({
    immediatelyRender: false,
    content: editing ? plainTextDoc(editing.body) : undefined,
    autofocus: editing ? "end" : false,
    extensions: [
      StarterKit.configure({
        bold: false,
        italic: false,
        strike: false,
        code: false,
        codeBlock: false,
        heading: false,
        bulletList: false,
        orderedList: false,
        listItem: false,
        blockquote: false,
        horizontalRule: false,
      }),
      Placeholder.configure({
        placeholder: parentId
          ? tr("Напишите ответ…", "Write a reply…")
          : target === "list-results"
            ? tr("Что вы думаете о топе?", "What do you think of this top?")
            : tr("Что вы думаете об обзоре?", "What do you think of this review?"),
      }),
    ],
    editorProps: {
      attributes: {
        class: "comment-composer__canvas",
        role: "textbox",
        "aria-label": parentId
          ? tr("Текст ответа", "Reply text")
          : tr("Текст комментария", "Comment text"),
        "aria-multiline": "true",
        "aria-describedby": `${countId} ${errorId}`,
      },
    },
    onUpdate: ({ editor: current }) => setText(current.getText({ blockSeparator: "\n" })),
  });
  const mutation = useMutation({
    mutationFn: () =>
      editing
        ? updateComment(reviewId, editing.id, text, target)
        : createComment(reviewId, text, parentId, target),
    onSuccess: (comment) => {
      if (editing) {
        onEdited?.(comment);
        return;
      }
      editor?.commands.clearContent();
      setText("");
      onCreated?.(comment);
    },
    onError: (error) => {
      if (
        editing &&
        error instanceof ApiError &&
        (error.status === 403 || error.status === 404)
      )
        onEditRejected?.(error);
    },
  });
  useEffect(() => {
    editor?.setEditable(!mutation.isPending);
  }, [editor, mutation.isPending]);
  const count = Array.from(text.trim()).length;
  // Сервер не сохраняет тот же текст, поэтому и отправлять его незачем.
  const unchanged = editing !== undefined && text.trim() === editing.body;
  const error =
    profanityMessage(mutation.error) ??
    (editing
      ? editError(mutation.error)
      : mutation.error instanceof ApiError && mutation.error.status === 404
        ? tr(
            "Обсуждение недоступно. Возможно, обзор больше не опубликован.",
            "The discussion is unavailable. The review may no longer be published.",
          )
        : mutation.error instanceof ApiError && mutation.error.status === 401
          ? tr(
              "Войдите в аккаунт, чтобы отправить комментарий. Текст сохранён в редакторе.",
              "Sign in to post a comment. Your text is kept in the editor.",
            )
          : mutation.isError
            ? tr(
                "Не удалось отправить комментарий. Текст сохранён — попробуйте ещё раз.",
                "Could not post the comment. Your text is saved — please try again.",
              )
            : null);

  return (
    <form
      ref={formRef}
      className="comment-composer"
      onSubmit={(event) => {
        event.preventDefault();
        if (
          canSubmit &&
          editor &&
          count > 0 &&
          count <= 2000 &&
          !unchanged &&
          !mutation.isPending
        )
          mutation.mutate();
      }}
    >
      {editing ? (
        <div className="comment-composer__reply">
          {tr("Редактирование комментария", "Editing the comment")}
          <button type="button" onClick={onCancel} disabled={mutation.isPending}>
            {tr("Отмена", "Cancel")}
          </button>
        </div>
      ) : parentId ? (
        <div className="comment-composer__reply">
          {replyTo
            ? `${tr("Ответ", "Replying to")} @${replyTo}`
            : tr("Ответ автору", "Replying to the author")}
          <button type="button" onClick={onCancel} disabled={mutation.isPending}>
            {tr("Отмена", "Cancel")}
          </button>
        </div>
      ) : null}
      <EditorContent editor={editor} />
      <div className="comment-composer__footer">
        <span
          id={countId}
          className={
            count > 2000
              ? "comment-composer__count comment-composer__count--invalid"
              : "comment-composer__count"
          }
        >
          {count} / 2000
        </span>
        <Button
          type="submit"
          disabled={
            !canSubmit ||
            !editor ||
            count === 0 ||
            count > 2000 ||
            unchanged ||
            mutation.isPending
          }
          aria-busy={mutation.isPending}
        >
          {editing
            ? mutation.isPending
              ? tr("Сохранение…", "Saving…")
              : tr("Сохранить", "Save")
            : mutation.isPending
              ? tr("Отправка…", "Sending…")
              : tr("Отправить", "Send")}
        </Button>
      </div>
      <div id={errorId}>
        {error ? (
          <p className="comment-composer__error" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </form>
  );
}

function editError(error: Error | null): string | null {
  if (!error) return null;
  if (error instanceof ApiError) {
    // 403 и 404 закрывают редактор: сообщение показывает сам комментарий.
    if (error.status === 403 || error.status === 404) return null;
    if (error.status === 422 && (!error.details?.field || error.details.field === "body"))
      return tr(
        "Комментарий должен содержать от 1 до 2000 символов.",
        "A comment must be 1 to 2000 characters long.",
      );
    if (error.status === 401)
      return tr(
        "Войдите в аккаунт, чтобы сохранить изменения. Текст сохранён в редакторе.",
        "Sign in to save your changes. Your text is kept in the editor.",
      );
  }
  return tr(
    "Не удалось сохранить изменения. Текст сохранён — попробуйте ещё раз.",
    "Could not save your changes. Your text is kept — please try again.",
  );
}
