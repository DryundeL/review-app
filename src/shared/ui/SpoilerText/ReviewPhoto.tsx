import { useEffect, useRef, useState } from "react";
import { tr } from "@/shared/i18n";
import type { ReviewPhoto as Photo } from "@/shared/lib/reviewHtml";

type ReviewPhotoProps = {
  photo: Photo;
  spoiler: boolean;
  alt: string;
  onOpen?: () => void;
};

/** A photo between paragraphs. Only phrasing elements: it may end up inside any tag. */
export function ReviewPhoto({ photo, spoiler, alt, onOpen }: ReviewPhotoProps) {
  const [covered, setCovered] = useState(spoiler);
  const [failed, setFailed] = useState(false);
  const imageRef = useRef<HTMLImageElement>(null);

  // The file may have failed before React attached onError to the server markup.
  useEffect(() => {
    const image = imageRef.current;
    if (image?.complete && image.naturalWidth === 0) setFailed(true);
  }, [covered]);

  if (failed)
    return (
      <span className="review-photo review-photo--missing">
        {tr("Фото недоступно", "Photo unavailable")}
      </span>
    );

  if (covered)
    return (
      <button
        type="button"
        className="review-photo review-photo--covered"
        // The size is known from the text, so nothing moves when the photo opens.
        style={{ width: photo.width, aspectRatio: `${photo.width} / ${photo.height}` }}
        onClick={() => setCovered(false)}
      >
        <strong>{tr("Спойлер", "Spoiler")}</strong>
        <span>{tr("Нажмите, чтобы показать", "Press to reveal")}</span>
      </button>
    );

  return (
    <button type="button" className="review-photo" disabled={!onOpen} onClick={onOpen}>
      <img
        ref={imageRef}
        src={photo.src}
        width={photo.width}
        height={photo.height}
        alt={alt}
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
      />
    </button>
  );
}
