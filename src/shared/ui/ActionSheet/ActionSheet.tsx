import { useState } from "react";
import { cn } from "@/shared/lib/cn";
import { Modal } from "../Modal";
import "./ActionSheet.css";
import { tr } from "@/shared/i18n";

export type SheetAction = {
  id: string;
  label: string;
  onSelect: () => void;
  danger?: boolean;
  disabled?: boolean;
};

type ActionSheetProps = {
  /** Подпись кнопки «⋯» для скринридера. */
  label?: string;
  title: string;
  actions: SheetAction[];
  disabled?: boolean;
};

/** Кнопка «⋯» и список редких действий: на телефоне шторкой снизу, на ПК диалогом. */
export function ActionSheet({ label, title, actions, disabled }: ActionSheetProps) {
  const [open, setOpen] = useState(false);
  const triggerLabel = label ?? tr("Ещё действия", "More actions");
  if (actions.length === 0) return null;

  return (
    <>
      <button
        type="button"
        className="ui-action-sheet__trigger"
        aria-label={triggerLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen(true)}
      >
        <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden focusable="false">
          <circle cx="4" cy="10" r="1.7" fill="currentColor" />
          <circle cx="10" cy="10" r="1.7" fill="currentColor" />
          <circle cx="16" cy="10" r="1.7" fill="currentColor" />
        </svg>
      </button>
      <Modal open={open} onOpenChange={setOpen} title={title} className="ui-action-sheet">
        <ul className="ui-action-sheet__list">
          {actions.map((action) => (
            <li key={action.id}>
              <button
                type="button"
                className={cn(
                  "ui-action-sheet__item",
                  action.danger && "ui-action-sheet__item--danger",
                )}
                disabled={action.disabled}
                onClick={() => {
                  // Сначала закрываем лист: действие может открыть свой диалог.
                  setOpen(false);
                  action.onSelect();
                }}
              >
                {action.label}
              </button>
            </li>
          ))}
        </ul>
      </Modal>
    </>
  );
}
