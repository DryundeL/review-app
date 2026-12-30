import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { useContext, useEffect, useState } from "react";
import { tr } from "@/shared/i18n";
import { PhotoCheckContext } from "./photoCheck";

export function PhotoView({
  editor,
  node,
  selected,
  updateAttributes,
  deleteNode,
}: NodeViewProps) {
  const [failed, setFailed] = useState(false);
  const { src, width, height, spoiler } = node.attrs;
  const check = useContext(PhotoCheckContext);
  // A picture already on the screen does not notice that its file was removed.
  useEffect(() => {
    if (!check) return;
    const controller = new AbortController();
    fetch(src, { method: "HEAD", cache: "no-store", signal: controller.signal })
      .then(({ status }) => status === 404 && setFailed(true))
      .catch(() => {});
    return () => controller.abort();
  }, [check, src]);
  return (
    <NodeViewWrapper
      className={selected ? "editor-photo editor-photo--selected" : "editor-photo"}
      contentEditable={false}
      data-drag-handle
    >
      {failed ? (
        <span className="editor-photo__missing">
          {tr("Фото недоступно", "Photo unavailable")}
        </span>
      ) : (
        <img
          src={src}
          width={width}
          height={height}
          alt={tr("Фото в обзоре", "Photo in the review")}
          onError={() => setFailed(true)}
        />
      )}
      {spoiler ? (
        <span className="editor-photo__spoiler">
          {tr("Скрыто как спойлер", "Hidden as a spoiler")}
        </span>
      ) : null}
      <div className="editor-photo__actions">
        <button
          type="button"
          disabled={!editor.isEditable}
          aria-pressed={spoiler}
          onClick={() => updateAttributes({ spoiler: !spoiler })}
        >
          {tr("Спойлер", "Spoiler")}
        </button>
        <button
          type="button"
          disabled={!editor.isEditable}
          onClick={() => {
            deleteNode();
            editor.commands.focus();
          }}
        >
          {tr("Удалить", "Delete")}
        </button>
      </div>
    </NodeViewWrapper>
  );
}
