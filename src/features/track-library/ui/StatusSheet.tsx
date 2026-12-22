import { useState } from "react";
import {
  LIBRARY_STATUSES,
  removalNeedsConfirmation,
  statusActionLabel,
  type LibraryEntry,
  type LibraryStatus,
} from "@/entities/library";
import { tr } from "@/shared/i18n";
import { cn } from "@/shared/lib/cn";
import type { MediaType } from "@/shared/types";
import { Button, Modal } from "@/shared/ui";
import { StatusIcon } from "./StatusIcon";

/** Выбор статуса; удаление с прогрессом или оценкой подтверждается вторым шагом. */
export function StatusSheet({
  open,
  onOpenChange,
  mediaType,
  entry,
  onSelect,
  onRemove,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mediaType: MediaType;
  entry: LibraryEntry | null;
  onSelect: (status: LibraryStatus) => void;
  onRemove: () => void;
}) {
  const [confirming, setConfirming] = useState(false);

  function setOpen(next: boolean) {
    setConfirming(false);
    onOpenChange(next);
  }

  function removeNow() {
    setOpen(false);
    onRemove();
  }

  return (
    <Modal
      open={open}
      onOpenChange={setOpen}
      title={
        confirming
          ? tr("Убрать из библиотеки?", "Remove from library?")
          : tr("Статус", "Status")
      }
      className="library-sheet"
    >
      {confirming ? (
        <div className="library-sheet__confirm">
          <p>
            {tr(
              "Прогресс, быстрая оценка и история изменений удалятся безвозвратно. Обзор останется.",
              "Progress, quick rating and change history will be permanently deleted. Your review stays.",
            )}
          </p>
          <div className="library-sheet__buttons">
            <Button variant="secondary" onClick={() => setConfirming(false)}>
              {tr("Отмена", "Cancel")}
            </Button>
            <Button
              variant="secondary"
              className="library-sheet__danger"
              onClick={removeNow}
            >
              {tr("Убрать", "Remove")}
            </Button>
          </div>
        </div>
      ) : (
        <ul className="library-sheet__list">
          {LIBRARY_STATUSES.map((status) => {
            const active = entry?.status === status;
            return (
              <li key={status}>
                <button
                  type="button"
                  aria-pressed={active}
                  className={cn("library-sheet__item", active && "is-on")}
                  onClick={() => {
                    setOpen(false);
                    if (!active) onSelect(status);
                  }}
                >
                  <StatusIcon status={status} />
                  {statusActionLabel(status, mediaType)}
                </button>
              </li>
            );
          })}
          {entry ? (
            <li>
              <button
                type="button"
                className="library-sheet__item library-sheet__danger"
                onClick={() =>
                  removalNeedsConfirmation(entry) ? setConfirming(true) : removeNow()
                }
              >
                {tr("Убрать из библиотеки", "Remove from library")}
              </button>
            </li>
          ) : null}
        </ul>
      )}
    </Modal>
  );
}
