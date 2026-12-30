import * as Dialog from "@radix-ui/react-dialog";
import { tr } from "@/shared/i18n";
import type { ReviewPhoto } from "@/shared/lib/reviewHtml";
import "./PhotoViewer.css";

type PhotoViewerProps = {
  photos: ReviewPhoto[];
  /** Undefined or out of range: nothing is open. */
  index: number | undefined;
  title: string;
  onClose: () => void;
};

/** One photo of a review on the whole screen. */
export function PhotoViewer({ photos, index, title, onClose }: PhotoViewerProps) {
  const photo = index === undefined ? undefined : photos[index];
  if (index === undefined || !photo) return null;
  const position = tr(
    `${index + 1} из ${photos.length}`,
    `${index + 1} of ${photos.length}`,
  );

  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="photo-viewer__overlay" />
        <Dialog.Content
          className="photo-viewer"
          aria-describedby={undefined}
          onClick={onClose}
        >
          <Dialog.Title className="sr-only">{title}</Dialog.Title>
          <img src={photo.src} width={photo.width} height={photo.height} alt={title} />
          <span className="photo-viewer__position">{position}</span>
          <Dialog.Close
            className="photo-viewer__close"
            aria-label={tr("Закрыть", "Close")}
            onClick={(event) => event.stopPropagation()}
          >
            ×
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
