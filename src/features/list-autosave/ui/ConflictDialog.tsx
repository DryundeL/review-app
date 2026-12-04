import { Button, Modal } from "@/shared/ui";
import "./ConflictDialog.css";
import { tr } from "@/shared/i18n";

type ConflictDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  busy: boolean;
  error: string | null;
  onReload: () => void;
  onOverwrite: () => void;
  title?: string;
  /** Код ошибки сессии: при REBASE_MISMATCH перезапись создала бы дубли строк. */
  errorCode?: string;
};

/** 409 REVISION_CONFLICT: объект изменили в другой вкладке или на другом устройстве. */
export function ConflictDialog({
  open,
  onOpenChange,
  busy,
  error,
  onReload,
  onOverwrite,
  title,
  errorCode,
}: ConflictDialogProps) {
  // Ответ не сопоставился с правками: перезапись создала бы строки повторно.
  const mismatch = errorCode === "REBASE_MISMATCH";
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={
        mismatch
          ? tr("Не удалось сопоставить изменения", "Could not reconcile the changes")
          : (title ?? tr("Объект изменился", "This item has changed"))
      }
    >
      <div className="list-conflict">
        <p>
          {mismatch
            ? tr(
                "Обновите страницу, чтобы загрузить актуальную версию.",
                "Refresh the page to load the latest version.",
              )
            : tr(
                "Объект изменили в другой вкладке или на другом устройстве. Автосохранение остановлено, ваши правки на месте.",
                "This item was changed in another tab or on another device. Autosave is paused; your edits are still here.",
              )}
        </p>
        {error ? (
          <p className="list-conflict__error" role="alert">
            {error}
          </p>
        ) : null}
        <Button disabled={busy} onClick={onReload}>
          {tr("Загрузить актуальную версию", "Load the latest version")}
        </Button>
        {mismatch ? null : (
          <Button variant="secondary" disabled={busy} onClick={onOverwrite}>
            {tr("Перезаписать своей", "Overwrite with mine")}
          </Button>
        )}
      </div>
    </Modal>
  );
}
