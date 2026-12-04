import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { fetchProfileAchievements, type Achievement } from "@/entities/achievement";
import { useContentReveal } from "@/shared/hooks/useContentReveal";
import { AppImage, Modal } from "@/shared/ui";
import "./AchievementsStrip.css";
import { tr } from "@/shared/i18n";

const PREVIEW_LIMIT = 6;

type AchievementsStripProps = {
  profileId: string;
};

export function AchievementsStrip({ profileId }: AchievementsStripProps) {
  const [open, setOpen] = useState(false);
  const query = useAchievements(profileId);

  if (query.isPending) {
    return (
      <div
        className="achievements-strip achievements-strip--skeleton"
        aria-busy="true"
        aria-label={tr("Загрузка достижений", "Loading achievements")}
      >
        <div className="achievements-strip__meta">
          <div className="achievements-strip__skeleton-bar" />
        </div>
        <div className="achievements-strip__previews" aria-hidden>
          <span className="achievements-strip__skeleton-dot" />
          <span className="achievements-strip__skeleton-dot" />
          <span className="achievements-strip__skeleton-dot" />
        </div>
      </div>
    );
  }

  if (query.isError || !query.data) return null;

  const list = query.data.achievements;
  const unlocked = list.filter((a) => Boolean(a.unlockedAt)).length;
  const total = list.length;
  const previews = pickPreviews(list, PREVIEW_LIMIT);

  return (
    <>
      <button
        type="button"
        className="achievements-strip"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <span className="achievements-strip__meta">
          <span className="achievements-strip__label">
            {tr("Достижения", "Achievements")}
          </span>
          <span className="achievements-strip__count">
            {unlocked}/{total}
          </span>
        </span>
        {previews.length > 0 ? (
          <span className="achievements-strip__previews" aria-hidden>
            {previews.map((item) => (
              <AchievementIcon
                key={item.code}
                achievement={item}
                className={
                  item.unlockedAt
                    ? "achievements-strip__preview"
                    : "achievements-strip__preview achievements-strip__preview--locked"
                }
                size="sm"
              />
            ))}
          </span>
        ) : null}
      </button>

      <Modal open={open} onOpenChange={setOpen} title={tr("Достижения", "Achievements")}>
        <AchievementsBoard achievements={list} />
      </Modal>
    </>
  );
}

type AchievementsBoardPageProps = {
  profileId: string;
};

/** Полная доска для /achievements (свой профиль). */
export function AchievementsBoardPage({ profileId }: AchievementsBoardPageProps) {
  const query = useAchievements(profileId);

  if (query.isPending) {
    return (
      <p className="achievements-board__empty" aria-busy="true">
        {tr("Загрузка…", "Loading…")}
      </p>
    );
  }

  if (query.isError || !query.data) {
    return (
      <p className="achievements-board__empty" role="status">
        {tr("Не удалось загрузить достижения.", "Could not load achievements.")}
      </p>
    );
  }

  const list = query.data.achievements;
  const unlocked = list.filter((a) => Boolean(a.unlockedAt)).length;

  return (
    <div className="achievements-page-board">
      <p className="achievements-page-board__count">
        {tr(
          `Открыто ${unlocked} из ${list.length}`,
          `${unlocked} of ${list.length} unlocked`,
        )}
      </p>
      <AchievementsBoard achievements={list} />
    </div>
  );
}

function AchievementsBoard({ achievements }: { achievements: Achievement[] }) {
  const boardRef = useRef<HTMLUListElement>(null);
  useContentReveal(boardRef, false);

  return (
    <ul className="achievements-board" role="list" ref={boardRef}>
      {achievements.length === 0 ? (
        <li className="achievements-board__empty">
          {tr("Пока нет достижений.", "No achievements yet.")}
        </li>
      ) : null}
      {achievements.map((item) => {
        const unlocked = Boolean(item.unlockedAt);
        return (
          <li
            key={item.code}
            data-reveal-id={`achievement:${item.code}`}
            className={
              unlocked
                ? "achievements-board__item"
                : "achievements-board__item achievements-board__item--locked"
            }
          >
            <AchievementIcon
              achievement={item}
              className="achievements-board__icon"
              size="md"
            />
            <h3 className="achievements-board__title">{item.title}</h3>
            {item.description ? (
              <p className="achievements-board__desc">{item.description}</p>
            ) : null}
            <div className="achievements-board__progress">
              <div
                className="achievements-board__bar"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(item.progress)}
                aria-label={`${item.title}: ${item.current} ${tr("из", "of")} ${item.target}`}
              >
                <div
                  className="achievements-board__bar-fill"
                  style={{ transform: `scaleX(${item.progress / 100})` }}
                />
              </div>
              <span className="achievements-board__stats">
                {unlocked ? tr("Открыто · ", "Unlocked · ") : ""}
                {item.current}/{item.target}
              </span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function useAchievements(profileId: string) {
  return useQuery({
    queryKey: ["profile-achievements", profileId],
    queryFn: ({ signal }) => fetchProfileAchievements(profileId, signal),
    enabled: Boolean(profileId),
  });
}

function pickPreviews(list: Achievement[], limit: number): Achievement[] {
  if (list.length === 0) return [];
  const unlocked = list.filter((a) => Boolean(a.unlockedAt));
  if (unlocked.length >= limit) return unlocked.slice(0, limit);
  const locked = list.filter((a) => !a.unlockedAt);
  return [...unlocked, ...locked].slice(0, limit);
}

function AchievementIcon({
  achievement,
  className,
  size,
}: {
  achievement: Achievement;
  className: string;
  size: "sm" | "md";
}) {
  const src = achievement.url;
  const [broken, setBroken] = useState(false);

  if (!src || broken) {
    return (
      <span
        className={`${className} ${
          size === "sm"
            ? "achievements-strip__preview--placeholder"
            : "achievements-board__icon--placeholder"
        }`}
        aria-hidden
      >
        {achievement.title.slice(0, 1).toUpperCase()}
      </span>
    );
  }

  return (
    <AppImage
      src={src}
      alt=""
      width={size === "sm" ? 28 : 48}
      height={size === "sm" ? 28 : 48}
      className={className}
      loading="lazy"
      decoding="async"
      onError={() => setBroken(true)}
    />
  );
}
