import type { MediaObjectSummary } from "@/entities/review";
import { tr } from "@/shared/i18n";
import { Modal } from "@/shared/ui";
import { AddTitleForm } from "./AddTitleForm";

type AddTitleDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pickLabel: string;
  onPick: (media: MediaObjectSummary) => void;
};

export function AddTitleDialog({
  open,
  onOpenChange,
  pickLabel,
  onPick,
}: AddTitleDialogProps) {
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={tr("Добавить по ссылке", "Add by a link")}
    >
      <AddTitleForm
        pickLabel={pickLabel}
        onPick={(media) => {
          onOpenChange(false);
          onPick(media);
        }}
      />
    </Modal>
  );
}
