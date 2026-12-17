import type { MediaType } from "../../../shared/types/media.ts";

/** Отметка «пройдено» текущего пользователя для одного произведения. */
export type CompletionState =
  { completed: true; completedAt: string } | { completed: false };

export type CompletionItem = {
  mediaObject: {
    id: string;
    type: MediaType;
    title: string;
    originalTitle?: string;
    posterUrl?: string;
  };
  completedAt: string;
};

export type CompletionList = {
  items: CompletionItem[];
  /** Число отметок с учётом фильтра `type`. */
  total: number;
};

export type ListCompletionsParams = {
  type?: MediaType | null;
  limit?: number;
  offset?: number;
};
