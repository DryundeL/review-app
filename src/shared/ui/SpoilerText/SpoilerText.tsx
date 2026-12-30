import { createElement, useId, useState, type ReactNode } from "react";
import { parseSpoilerText } from "@/shared/lib/spoilerText";
import {
  isHtmlBody,
  parseReviewBodyHtml,
  withSpoilers,
  type ReviewHtmlNode,
} from "@/shared/lib/reviewHtml";
import { cn } from "@/shared/lib/cn";
import { ReviewPhoto } from "./ReviewPhoto";
import "./SpoilerText.css";
import { tr } from "@/shared/i18n";

type SpoilerTextProps = {
  text: string;
  className?: string;
  /** В редакторе спойлер виден и не кликается. */
  preview?: boolean;
  /** What the photos belong to, for their description. */
  photoTitle?: string;
  onPhotoOpen?: (index: number) => void;
};

export function SpoilerText({
  text,
  className,
  preview = false,
  photoTitle = "",
  onPhotoOpen,
}: SpoilerTextProps) {
  // Без DOM: одинаково на сервере и в браузере. Не формат review-api — выводим текстом.
  const tree = isHtmlBody(text) ? parseReviewBodyHtml(text) : null;
  if (tree) {
    let photos = 0;
    const renderPhoto = (node: PhotoNode, key: number) => {
      const index = photos++;
      return (
        <ReviewPhoto
          key={key}
          photo={node.photo}
          spoiler={node.spoiler && !preview}
          alt={tr(
            `Фото ${index + 1}, обзор «${photoTitle}»`,
            `Photo ${index + 1}, review of ${photoTitle}`,
          )}
          onOpen={onPhotoOpen && (() => onPhotoOpen(index))}
        />
      );
    };
    return (
      <div className={cn("spoiler-text", className)}>
        {renderHtmlNodes(withSpoilers(tree), preview, renderPhoto)}
      </div>
    );
  }
  const segments = parseSpoilerText(text);

  return (
    <span className={cn("spoiler-text", className)}>
      {segments.map((segment, index) =>
        segment.kind === "text" ? (
          <span key={index}>{segment.text}</span>
        ) : (
          <SpoilerPlaque key={index} text={segment.text} lockedOpen={preview} />
        ),
      )}
    </span>
  );
}

type PhotoNode = Extract<ReviewHtmlNode, { kind: "photo" }>;

function renderHtmlNodes(
  nodes: ReviewHtmlNode[],
  preview: boolean,
  renderPhoto: (node: PhotoNode, key: number) => ReactNode,
): ReactNode[] {
  return nodes.map((node, index) => {
    if (node.kind === "text") return node.text;
    if (node.kind === "photo") return renderPhoto(node, index);
    if (node.kind === "spoiler")
      return <SpoilerPlaque key={index} text={node.text} lockedOpen={preview} />;
    if (node.tag === "br") return createElement("br", { key: index });
    return createElement(
      node.tag,
      { key: index },
      ...renderHtmlNodes(node.children, preview, renderPhoto),
    );
  });
}

function SpoilerPlaque({ text, lockedOpen }: { text: ReactNode; lockedOpen: boolean }) {
  const [revealed, setRevealed] = useState(false);
  const labelId = useId();
  const isOpen = lockedOpen || revealed;

  if (lockedOpen) {
    return (
      <span className="spoiler-plaque spoiler-plaque--open" data-spoiler="open">
        {text}
      </span>
    );
  }

  // span + role=button: <button> часто ломает inline-перенос и выглядит плашкой.
  return (
    <span
      role="button"
      tabIndex={0}
      className={isOpen ? "spoiler-plaque spoiler-plaque--open" : "spoiler-plaque"}
      aria-expanded={isOpen}
      aria-describedby={labelId}
      onClick={() => setRevealed((current) => !current)}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          setRevealed((current) => !current);
        }
      }}
    >
      <span id={labelId} className="sr-only">
        {isOpen
          ? tr(
              "Спойлер открыт. Нажмите, чтобы скрыть.",
              "Spoiler revealed. Click to hide.",
            )
          : tr(
              "Скрытый спойлер. Нажмите, чтобы показать.",
              "Hidden spoiler. Click to reveal.",
            )}
      </span>
      {isOpen ? (
        <span className="spoiler-plaque__content">{text}</span>
      ) : (
        <span aria-hidden className="spoiler-plaque__label">
          {tr("Спойлер", "Spoiler")}
        </span>
      )}
    </span>
  );
}
