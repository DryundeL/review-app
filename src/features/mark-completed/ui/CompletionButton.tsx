import { completionLabel } from "@/entities/completion";
import { useAuthSession } from "@/features/auth";
import { tr } from "@/shared/i18n";
import { cn } from "@/shared/lib/cn";
import type { MediaObjectRef } from "@/shared/lib/mediaObject";
import { Button } from "@/shared/ui";
import { useCompletion } from "../model/useCompletion";
import "./CompletionButton.css";

type CompletionButtonProps = {
  media: MediaObjectRef;
  /** `compact` — круглая кнопка-галочка для строк списков. */
  variant?: "full" | "compact";
  className?: string;
};

/** Переключатель «Прочитал / Посмотрел / Сыграл». Гостю не показывается. */
export function CompletionButton({
  media,
  variant = "full",
  className,
}: CompletionButtonProps) {
  const { profile } = useAuthSession();
  const signedIn = profile !== null;
  const { query, mutation } = useCompletion(media, signedIn);
  if (!signedIn) return null;

  const label = completionLabel(media.type);
  // Пока идёт запрос, показываем целевое состояние: нажатие отзывается сразу.
  const completed = mutation.isPending
    ? mutation.variables
    : query.data?.completed === true;
  const unknown = !query.data;
  const busy = query.isLoading || mutation.isPending;
  const failed = query.isError || mutation.isError;
  const actionLabel = query.isError
    ? tr(`${label}: повторить загрузку`, `${label}: reload`)
    : completed
      ? tr(`${label} — снять отметку`, `${label} — remove mark`)
      : tr(`Отметить: ${label.toLowerCase()}`, `Mark as ${label.toLowerCase()}`);

  function handleClick() {
    if (query.isError) {
      void query.refetch();
      return;
    }
    if (unknown || mutation.isPending) return;
    mutation.mutate(!completed);
  }

  const common = {
    type: "button" as const,
    "aria-pressed": unknown ? undefined : completed,
    "aria-busy": busy,
    disabled: (unknown && !query.isError) || mutation.isPending,
    title: failed
      ? tr("Не удалось обновить отметку", "Could not update the mark")
      : actionLabel,
    onClick: handleClick,
  };

  if (variant === "compact") {
    return (
      <button
        {...common}
        aria-label={actionLabel}
        className={cn(
          "completion-toggle",
          completed && "completion-toggle--on",
          failed && "completion-toggle--error",
          className,
        )}
      >
        <CheckIcon />
      </button>
    );
  }

  return (
    <div className={cn("completion-control", className)}>
      <Button
        {...common}
        variant={completed ? "primary" : "secondary"}
        className={cn("completion-control__button", completed && "is-on")}
      >
        <CheckIcon />
        {label}
      </Button>
      {mutation.isError ? (
        <p className="completion-control__error" role="alert">
          {tr("Не удалось изменить отметку.", "Could not update the mark.")}
        </p>
      ) : null}
      {query.isError ? (
        <p className="completion-control__error" role="alert">
          {tr(
            "Не удалось загрузить отметку. Нажмите, чтобы повторить.",
            "Could not load the mark. Tap to retry.",
          )}
        </p>
      ) : null}
    </div>
  );
}

function CheckIcon() {
  return (
    <svg
      className="completion-icon"
      viewBox="0 0 24 24"
      width="18"
      height="18"
      aria-hidden
      focusable="false"
    >
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="m5 12.5 4.5 4.5L19 7.5"
      />
    </svg>
  );
}
