import { useQuery } from "@tanstack/react-query";
import { fetchFollowState } from "@/entities/user";
import { useAuthSession } from "@/features/auth";
import { Button } from "@/shared/ui";
import { useFollowToggle } from "./model/useFollowUser";
import "./FollowButton.css";
import { tr } from "@/shared/i18n";

export function FollowButton({ userId }: { userId: string }) {
  const { profile } = useAuthSession();
  const stateQuery = useQuery({
    queryKey: ["follow-status", userId],
    queryFn: ({ signal }) => fetchFollowState(userId, signal),
    enabled: Boolean(profile && profile.id !== userId),
  });
  const mutation = useFollowToggle();
  if (!profile || profile.id === userId) return null;
  const state = stateQuery.data;
  return (
    <div className="follow-control">
      <Button
        className="follow-control__button"
        type="button"
        variant={state?.followStatus === "none" ? "primary" : "secondary"}
        aria-busy={stateQuery.isLoading || mutation.isPending}
        disabled={!state || stateQuery.isError || mutation.isPending}
        onClick={() =>
          mutation.mutate({ userId, nextFollowing: state?.followStatus === "none" })
        }
      >
        {!state
          ? tr("Загрузка…", "Loading…")
          : state.followStatus === "pending"
            ? tr("Отменить запрос", "Cancel request")
            : state.isFollowing
              ? tr("Отписаться", "Unfollow")
              : tr("Подписаться", "Follow")}
      </Button>
      {state?.followStatus === "pending" ? (
        <span role="status"> {tr("Запрос отправлен", "Request sent")}</span>
      ) : null}
      {mutation.isError ? (
        <p role="alert">
          {tr("Не удалось изменить подписку.", "Could not update the follow.")}
        </p>
      ) : null}
      {stateQuery.isError ? (
        <Button variant="secondary" onClick={() => void stateQuery.refetch()}>
          {tr("Повторить загрузку подписки", "Reload follow status")}
        </Button>
      ) : null}
    </div>
  );
}
