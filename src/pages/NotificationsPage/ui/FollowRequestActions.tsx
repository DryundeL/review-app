import { useRef } from "react";
import { useResolveFollowRequest } from "@/features/follow-user";
import { tr } from "@/shared/i18n";
import { Button } from "@/shared/ui";
import { errorMessage } from "../model/errorMessage";

type FollowRequestActionsProps = {
  userId: string;
  /** Заявка есть в списке входящих. */
  pending: boolean;
  /** id фразы карточки: у кнопок в списке одинаковые подписи. */
  describedBy: string;
  onResolved: () => void;
};

export function FollowRequestActions({
  userId,
  pending,
  describedBy,
  onResolved,
}: FollowRequestActionsProps) {
  const resolve = useResolveFollowRequest();
  // Второе нажатие может прийти раньше, чем кнопки станут неактивными.
  const busyRef = useRef(false);

  async function handle(accept: boolean) {
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      const outcome = await resolve.mutateAsync({ userId, accept });
      if (outcome !== "gone") onResolved();
    } catch {
      // Ошибку показывает resolve.isError.
    } finally {
      busyRef.current = false;
    }
  }

  const showButtons = !resolve.data && (pending || resolve.isPending);
  const outcomeText = {
    accepted: tr("Заявка принята", "Request accepted"),
    declined: tr("Заявка отклонена", "Request declined"),
    gone: tr("Заявки уже нет", "This request is gone"),
  };
  if (!showButtons && !resolve.data) return null;

  return (
    <div className="notes__request">
      {showButtons ? (
        <div className="notes__request-buttons">
          <Button
            aria-describedby={describedBy}
            disabled={resolve.isPending}
            onClick={() => void handle(true)}
          >
            {tr("Принять", "Accept")}
          </Button>
          <Button
            variant="secondary"
            aria-describedby={describedBy}
            disabled={resolve.isPending}
            onClick={() => void handle(false)}
          >
            {tr("Отклонить", "Decline")}
          </Button>
        </div>
      ) : null}
      {resolve.data ? (
        <p className="notes__request-status" role="status">
          {outcomeText[resolve.data]}
        </p>
      ) : null}
      {resolve.isError ? (
        <p className="notifications-page__error" role="alert">
          {errorMessage(
            resolve.error,
            tr("Не удалось обработать заявку.", "Could not process the request."),
          )}
        </p>
      ) : null}
    </div>
  );
}
