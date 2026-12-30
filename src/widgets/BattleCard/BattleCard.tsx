import { useId, type CSSProperties, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  battleLeaders,
  battlePercents,
  timeLeftText,
  type BattleSummary,
} from "@/entities/battle";
import { useAuthSession } from "@/features/auth";
import { useVoteBattle } from "@/features/vote-battle";
import { ApiError } from "@/shared/api";
import { plural, tr } from "@/shared/i18n";
import { cn } from "@/shared/lib/cn";
import { loginPath } from "@/shared/lib/returnPath";
import { MediaPoster } from "@/shared/ui";
import "./BattleCard.css";

type BattleCardProps = {
  battle: BattleSummary;
  /** Страница битвы: вопрос — заголовок страницы, а не ссылка на неё. */
  page?: boolean;
  /** Голосовать нельзя: битву скрыл модератор. */
  closed?: boolean;
  /** Метка над вопросом: в общей ленте битву надо отличать от обзоров и топов. */
  badge?: ReactNode;
  /** Кнопка справа от вопроса, например жалоба. */
  action?: ReactNode;
};

/** Карточка голосования для ленты, раздела, профиля и страницы битвы. */
export function BattleCard({
  battle,
  page = false,
  closed = false,
  badge,
  action,
}: BattleCardProps) {
  const questionId = useId();
  const navigate = useNavigate();
  const { profile } = useAuthSession();
  const vote = useVoteBattle(battle.id);
  const path = `/battles/${battle.id}`;

  if (vote.error instanceof ApiError && vote.error.status === 404) {
    return (
      <p className="battle-card__gone" role="status">
        {tr("Битва больше недоступна", "This battle is no longer available")}
      </p>
    );
  }

  const percents = battlePercents(battle.options);
  const leaders = battle.ended ? battleLeaders(battle.options) : [];
  const draw = leaders.length > 1;
  const chosen = battle.options.find((option) => option.id === battle.viewerOptionId);

  function choose(optionId: string) {
    if (!profile) navigate(loginPath(path));
    // Повторный голос за тот же вариант сервер не меняет — не тратим запрос.
    else if (optionId !== battle.viewerOptionId) vote.mutate(optionId);
  }

  return (
    <article className={page ? "battle-card battle-card--page" : "battle-card"}>
      <div className="battle-card__head">
        <div className="battle-card__heading">
          {badge}
          {page ? (
            <h1 id={questionId} className="battle-card__question">
              {battle.question}
            </h1>
          ) : (
            <h2 id={questionId} className="battle-card__question">
              <Link to={path}>{battle.question}</Link>
            </h2>
          )}
        </div>
        {action}
      </div>

      <div
        className={cn(
          "battle-card__options",
          battle.options.length > 4 && "battle-card__options--rows",
        )}
        role="group"
        aria-labelledby={questionId}
        aria-busy={vote.isPending}
      >
        {battle.options.map((option, index) => {
          const percent = percents?.[index];
          const pressed = option.id === battle.viewerOptionId;
          const leads = leaders.includes(option.id);
          return (
            <button
              key={option.id}
              type="button"
              className={cn(
                "battle-card__option",
                leads && "battle-card__option--winner",
              )}
              aria-pressed={pressed}
              disabled={vote.isPending || closed || battle.ended}
              onClick={() => choose(option.id)}
            >
              <span className="battle-card__image">
                <MediaPoster title={option.title} posterUrl={option.imageUrl} />
                {pressed ? <CheckBadge /> : null}
                {index === 0 && battle.options.length === 2 ? (
                  <span className="battle-card__versus" aria-hidden>
                    VS
                  </span>
                ) : null}
              </span>
              <span className="battle-card__caption">
                <span className="battle-card__title">
                  {leads ? <WinnerStar draw={draw} /> : null}
                  {option.title}
                </span>
                {percent !== undefined ? (
                  <span className="battle-card__percent">{percent}%</span>
                ) : null}
              </span>
              {percent !== undefined ? (
                <span
                  className="battle-card__bar"
                  style={{ "--battle-share": percent / 100 } as CSSProperties}
                  aria-hidden
                />
              ) : null}
            </button>
          );
        })}
      </div>

      <p className="battle-card__stats" role="status">
        {battle.ended ? (
          <strong className="battle-card__ended">
            {endedText(battle.votesCount, draw)}
          </strong>
        ) : null}
        {battle.ended && battle.votesCount > 0 ? " · " : null}
        {battle.ended && battle.votesCount === 0
          ? null
          : `${battle.votesCount} ${plural(
              battle.votesCount,
              ["голос", "голоса", "голосов"],
              ["vote", "votes"],
            )}`}
        {chosen ? ` · ${tr("Ваш голос", "Your vote")}: ${chosen.title}` : null}
        {battle.endsAt && !battle.ended ? (
          // The server and the browser count the time a moment apart.
          <span suppressHydrationWarning>
            {` · ${timeLeftText(battle.endsAt, Date.now())}`}
          </span>
        ) : null}
      </p>
      {vote.isError ? (
        <p className="battle-card__error" role="alert">
          {voteErrorText(vote.error)}
        </p>
      ) : null}
    </article>
  );
}

function endedText(votesCount: number, draw: boolean): string {
  if (votesCount === 0)
    return tr("Завершена, никто не проголосовал", "Finished, nobody voted");
  return draw ? tr("Завершена. Ничья", "Finished. Draw") : tr("Завершена", "Finished");
}

function voteErrorText(error: Error): string {
  if (error instanceof ApiError && error.code === "BATTLE_ENDED")
    return tr("Голосование завершено", "Voting has ended");
  // Тексты 4xx битв на бэкенде технические («invalid input»), их не показываем.
  if (error instanceof ApiError && (error.status === 429 || error.status === 0))
    return error.message;
  return tr(
    "Не удалось проголосовать. Попробуйте ещё раз.",
    "Could not vote. Please try again.",
  );
}

function WinnerStar({ draw }: { draw: boolean }) {
  return (
    <span className="battle-card__star">
      <span aria-hidden>★</span>
      <span className="sr-only">
        {draw ? tr("Ничья", "Draw") : tr("Победитель", "Winner")}
      </span>{" "}
    </span>
  );
}

function CheckBadge() {
  return (
    <span className="battle-card__check" aria-hidden>
      <svg viewBox="0 0 20 20" width="16" height="16" focusable="false">
        <path
          d="m4.5 10.5 3.6 3.6 7.4-8"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}
