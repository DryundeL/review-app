import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { useState } from "react";
import { tr } from "@/shared/i18n";

export function PhotoView({
  editor,
  node,
  selected,
  updateAttributes,
  deleteNode,
}: NodeViewProps) {
  const [failed, setFailed] = useState(false);
  const { src, width, height, spoiler } = node.attrs;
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
