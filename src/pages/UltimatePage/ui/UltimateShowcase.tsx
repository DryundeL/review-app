import { useState, type ReactNode } from "react";
import {
  ULTIMATE_BADGE_TYPES,
  ultimateBadgeImage,
  ultimateSetImages,
  type UltimateSet,
} from "@/entities/ultimate";
import type { RemoteReviewAuthor, RemoteReviewSummary } from "@/entities/review";
import { useAuthSession } from "@/features/auth";
import { intlLocale, tr } from "@/shared/i18n";
import { MAX_REVIEW_BODY, MAX_ULTIMATE_REVIEW_BODY } from "@/shared/lib/reviewHtml";
import { mediaTypeLabel } from "@/shared/types";
import { AppImage, UserAvatar, UserName } from "@/shared/ui";
import { BattleCard } from "@/widgets/BattleCard";
import { FeedReviewItem } from "@/widgets/Feed";
import "./UltimateShowcase.css";

const SETS = [
  "emerald",
  "sapphire",
  "amethyst",
] as const satisfies readonly UltimateSet[];
const SET_BADGE = { emerald: "book", sapphire: "movie", amethyst: "game" } as const;

function setName(set: UltimateSet): string {
  switch (set) {
    case "emerald":
      return tr("Изумруд", "Emerald");
    case "sapphire":
      return tr("Сапфир", "Sapphire");
    case "amethyst":
      return tr("Аметист", "Amethyst");
  }
}

/** The person's own name, avatar and review in a chosen set; `children` go between the two. */
export function TryOn({ children }: { children: ReactNode }) {
  const { profile } = useAuthSession();
  const [set, setSet] = useState<UltimateSet>("sapphire");
  const images = ultimateSetImages(set);
  const badge = ultimateBadgeImage(SET_BADGE[set]);
  const username = profile?.username || profile?.firstName || "review-hub";
  const label = profile?.username ? `@${username}` : username;
  const author: RemoteReviewAuthor = {
    id: profile?.id ?? "",
    username,
    isFollowing: false,
    photoUrl: profile?.photoUrl,
  };

  return (
    <>
      <div
        className="ultimate-hero"
        // The pictures are dark in both themes.
        data-theme="dark"
        style={{ ["--ultimate-hero" as string]: `url("${images.background}")` }}
      >
        <UserAvatar
          className="ultimate-hero__avatar"
          label={username}
          photoUrl={profile?.photoUrl}
          frameUrl={images.avatarFrame}
        />
        <UserName
          className="ultimate-hero__name"
          nameplate={images.nameplate}
          badge={badge}
          sample
        >
          {label}
        </UserName>
        <fieldset className="ultimate-hero__sets">
          <legend>
            {profile
              ? tr("Примерка на вашем профиле", "Try it on your profile")
              : tr("Примерка", "Try it on")}
          </legend>
          {SETS.map((name) => (
            <label
              key={name}
              className={`ultimate-hero__set ultimate-hero__set--${name}`}
            >
              <input
                type="radio"
                name="ultimate-set"
                checked={set === name}
                onChange={() => setSet(name)}
              />
              <span className="sr-only">{setName(name)}</span>
            </label>
          ))}
        </fieldset>
      </div>

      {children}

      <section className="ultimate-page__section ultimate-compare">
        <h2>{tr("Ваши обзоры в ленте", "Your reviews in the feed")}</h2>
        <h3>{tr("Без подписки", "Without a subscription")}</h3>
        <SampleReview author={author} />
        <h3 className="ultimate-page__gold">{tr("С Ultimate", "With Ultimate")}</h3>
        <SampleReview author={{ ...author, ...images, badge }} />
      </section>
    </>
  );
}

/** A picture of a feed post: the review does not exist, so nothing in it can be pressed. */
function SampleReview({ author }: { author: RemoteReviewAuthor }) {
  const review: RemoteReviewSummary = {
    id: "sample",
    authorId: author.id,
    author,
    mediaObject: { id: "sample", title: tr("Матрица", "The Matrix"), type: "movie" },
    title: tr("Почему стоит посмотреть", "Why it is worth watching"),
    rating: 9,
    status: "published",
    hasSpoilers: false,
    likesCount: 24,
    dislikesCount: 1,
    viewsCount: 180,
    commentsCount: 6,
  };
  return (
    <div inert data-nosnippet>
      <FeedReviewItem review={review} viewerId={author.id} />
    </div>
  );
}

const SAMPLE_VOTES = [
  ["game", 41],
  ["series", 27],
  ["movie", 18],
  ["book", 9],
  ["manga", 5],
] as const;

/** Like the sample review: a picture of a finished battle that does not exist. */
function SampleBattle() {
  return (
    <div inert data-nosnippet>
      <BattleCard
        battle={{
          id: "sample",
          question: tr("Что выбрать на выходные?", "What to pick for the weekend?"),
          votesCount: SAMPLE_VOTES.reduce((sum, [, votes]) => sum + votes, 0),
          ended: true,
          options: SAMPLE_VOTES.map(([type, votesCount]) => ({
            id: type,
            title: mediaTypeLabel(type),
            imageUrl: ultimateBadgeImage(type),
            votesCount,
          })),
        }}
      />
    </div>
  );
}

export function Perks() {
  const sample = ultimateSetImages("sapphire").background;
  return (
    <div className="ultimate-perks">
      <section className="ultimate-page__section">
        <h2>{tr("Своя аватарка", "Your own avatar")}</h2>
        <div className="ultimate-avatars" aria-hidden>
          {SETS.map((set) => {
            const { background, avatarFrame } = ultimateSetImages(set);
            return (
              <UserAvatar
                key={set}
                className="ultimate-avatars__item"
                label=""
                photoUrl={background}
                frameUrl={avatarFrame}
              />
            );
          })}
        </div>
        <p>
          {tr(
            "Поставьте любое фото вместо фото из Telegram. Кадр выбираете сами.",
            "Use any photo instead of the Telegram one. You choose the frame yourself.",
          )}
        </p>
      </section>

      <section className="ultimate-page__section">
        <h2>{tr("Фото в обзорах", "Photos in reviews")}</h2>
        <div className="ultimate-photos" aria-hidden>
          <AppImage src={sample} alt="" loading="lazy" />
          <div className="ultimate-photos__spoiler">{tr("Спойлер", "Spoiler")}</div>
        </div>
        <p>
          {tr(
            "До 10 фото между абзацами. Любое можно скрыть как спойлер.",
            "Up to 10 photos between paragraphs. Any of them can be hidden as a spoiler.",
          )}
        </p>
      </section>

      <section className="ultimate-page__section ultimate-perks__tall">
        <h2>{tr("Битвы и тир-листы", "Battles and tier lists")}</h2>
        <SampleBattle />
        <ul className="ultimate-battles">
          <li>
            {tr(
              "Битвы до 8 вариантов. Голосование закончится через 1, 3 или 7 дней, и все увидят победителя.",
              "Battles of up to 8 options. Voting ends in 1, 3 or 7 days, and everyone sees the winner.",
            )}
          </li>
          <li>
            {tr(
              "Шаблоны до 100 элементов и 20 тиров.",
              "Templates of up to 100 items and 20 tiers.",
            )}
          </li>
          <li>
            {tr(
              "По топам всех, кто взял ваш шаблон, складывается общий рейтинг.",
              "The tops of everyone who uses your template make a common rating.",
            )}
          </li>
        </ul>
      </section>
      <section className="ultimate-page__section">
        <h2>{tr("Свои произведения в каталоге", "Your titles in the catalog")}</h2>
        <p>
          {tr(
            "Не нашли произведение? Вставьте ссылку с Кинопоиска, IMDb, Shikimori, Steam или Википедии, и оно появится в каталоге. До 10 в сутки.",
            "No title you need? Paste a link from Kinopoisk, IMDb, Shikimori, Steam or Wikipedia, and it appears in the catalog. Up to 10 a day.",
          )}
        </p>
      </section>

      <section className="ultimate-page__section">
        <h2>
          {tr(
            "Три набора: рамка, фон, подложка, плашка",
            "Three sets: frame, background, backdrop, nameplate",
          )}
        </h2>
        <ul className="ultimate-sets">
          {SETS.map((set) => {
            const { backdrop, avatarFrame } = ultimateSetImages(set);
            return (
              <li
                key={set}
                data-theme="dark"
                style={{ backgroundImage: `url("${backdrop}")` }}
              >
                <AppImage src={avatarFrame} alt="" loading="lazy" objectFit="contain" />
                {setName(set)}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="ultimate-page__section">
        <h2>{tr("Значок у ника: один из 14", "A badge by your name: one of 14")}</h2>
        <ul className="ultimate-badges">
          {ULTIMATE_BADGE_TYPES.map((type) => (
            <li key={type}>
              <AppImage
                src={ultimateBadgeImage(type)}
                alt={mediaTypeLabel(type)}
                title={mediaTypeLabel(type)}
                loading="lazy"
                objectFit="contain"
              />
            </li>
          ))}
        </ul>
      </section>

      <section className="ultimate-page__section">
        <h2>{tr("Обзоры в 2,5 раза длиннее", "Reviews 2.5 times longer")}</h2>
        <dl className="ultimate-length">
          <LengthRow label={tr("Без подписки", "Without")} characters={MAX_REVIEW_BODY} />
          <LengthRow label="Ultimate" characters={MAX_ULTIMATE_REVIEW_BODY} />
        </dl>
      </section>
    </div>
  );
}

function LengthRow({ label, characters }: { label: string; characters: number }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        <span
          className="ultimate-length__bar"
          style={{ width: `${(characters / MAX_ULTIMATE_REVIEW_BODY) * 100}%` }}
          aria-hidden
        />
        <span>
          {characters.toLocaleString(intlLocale())} {tr("символов", "characters")}
        </span>
      </dd>
    </div>
  );
}
