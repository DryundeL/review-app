import type { MediaType } from "../../../shared/types/media.ts";

export type BattleAuthor = {
  id: string;
  username: string;
  photoUrl?: string;
  avatarFrame?: string;
  nameplate?: string;
  badge?: string;
};

export type BattleOption = {
  id: string;
  title: string;
  /** Нет поля — адрес не прошёл проверку, показываем заглушку. */
  imageUrl?: string;
  /** Только у вариантов из каталога. */
  mediaObject?: { type: MediaType; id: string };
  /** Только автору битвы и проголосовавшим. Нет поля — результаты скрыты, это не 0. */
  votesCount?: number;
};

/** Общая часть битвы: одинакова в ленте и в собственных эндпоинтах битв. */
export type BattlePoll = {
  /** Всего голосов, видно всем. */
  votesCount: number;
  viewerOptionId?: string;
  /** 2–4 варианта в порядке автора. */
  options: BattleOption[];
};

/** То, что рисует карточка голосования. */
export type BattleSummary = BattlePoll & { id: string; question: string };

export type Battle = BattleSummary & {
  author: BattleAuthor;
  /** Приходит только автору: битву скрыл модератор. */
  moderation?: "hidden";
  createdAt: string;
};

export type BattlePage = { items: Battle[]; nextCursor: string | null };

export type BattleOptionInput =
  | {
      mediaObjectType: MediaType;
      mediaObjectId: string;
      title?: string;
      imageId?: string;
    }
  | { title: string; imageId: string };

export type BattleInput = { question: string; options: BattleOptionInput[] };
