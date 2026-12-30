// Относительные импорты с `.ts`: файл тестируется `node --test` без алиасов.
import type {
  TemplateInput,
  TemplateItemInput,
} from "../../../entities/list/api/listsApi.ts";
import type { ReadinessInput } from "../../../entities/list/model/readiness.ts";
import type { Format, Template } from "../../../entities/list/model/types.ts";
import { tr } from "../../../shared/i18n/index.ts";

/** `key` — стабильный ключ строки: id сервера или локальный UUID для новых. */
export type DraftTier = { key: string; id?: string; name: string; color: string };

export type DraftItem = {
  key: string;
  id?: string;
  /** Привязка к каталогу: тип и id только вместе. */
  mediaObjectType?: string;
  mediaObjectId?: string;
  /** Тип произведения каталога — только для подписи, на сервер не уходит. */
  mediaType?: string;
  title: string;
  /** Название из каталога у нового элемента: свой `title` уходит, только если отличается. */
  catalogTitle?: string;
  /** Только если картинку заменили в этом редакторе. */
  imageId?: string;
  imageUrl?: string;
};

export type TemplateDraft = {
  title: string;
  description: string;
  typeCode: string;
  format: Format;
  tiers: DraftTier[];
  items: DraftItem[];
};

export function draftFromTemplate(t: Template): TemplateDraft {
  return {
    title: t.title,
    description: t.description,
    typeCode: t.typeCode,
    format: t.format,
    tiers: t.tiers.map((tier) => ({
      key: tier.id,
      id: tier.id,
      name: tier.name,
      color: tier.color,
    })),
    items: t.items.map((item) => ({
      key: item.id,
      id: item.id,
      ...(item.mediaObjectType && item.mediaObjectId
        ? { mediaObjectType: item.mediaObjectType, mediaObjectId: item.mediaObjectId }
        : {}),
      ...(item.mediaType ? { mediaType: item.mediaType } : {}),
      title: item.title,
      ...(item.imageUrl ? { imageUrl: item.imageUrl } : {}),
    })),
  };
}

const usesTiers = (draft: TemplateDraft) => draft.format === "tiers";

function itemInput(item: DraftItem): TemplateItemInput {
  const image = item.imageId ? { imageId: item.imageId } : {};
  if (item.id) return { id: item.id, title: item.title, ...image };
  if (item.mediaObjectType && item.mediaObjectId) {
    const ownTitle = item.title.trim() !== "" && item.title !== item.catalogTitle;
    return {
      mediaObjectType: item.mediaObjectType,
      mediaObjectId: item.mediaObjectId,
      ...(ownTitle ? { title: item.title } : {}),
      ...image,
    };
  }
  // Свой элемент создаётся только после загрузки картинки, поэтому imageId есть.
  return { title: item.title, imageId: item.imageId ?? "" };
}

export function toTemplateInput(draft: TemplateDraft, revision: number): TemplateInput {
  return {
    revision,
    title: draft.title,
    description: draft.description,
    typeCode: draft.typeCode,
    format: draft.format,
    tiers: usesTiers(draft)
      ? draft.tiers.map((tier) => ({
          ...(tier.id ? { id: tier.id } : {}),
          name: tier.name,
          color: tier.color,
        }))
      : [],
    items: draft.items.map(itemInput),
  };
}

/**
 * Сервер сохраняет порядок запроса: новый объект с индексом i получил id из saved[i].
 * Если длины не совпали, сопоставить новые объекты нельзя — бросаем, иначе следующий
 * PUT создал бы их повторно (ListAutosave переходит в конфликт до reload).
 */
function assignedIds<T extends { key: string; id?: string }>(
  sent: T[],
  saved: { id: string }[],
): Map<string, string> {
  const ids = new Map<string, string>();
  if (!sent.some((entry) => !entry.id)) return ids;
  if (sent.length !== saved.length) {
    throw new Error(
      tr(
        "Ответ сервера не совпадает с отправленным списком.",
        "The server response does not match the submitted list.",
      ),
    );
  }
  sent.forEach((entry, index) => {
    if (!entry.id) ids.set(entry.key, saved[index].id);
  });
  return ids;
}

/**
 * Локальный draft накладывается на ответ PUT (и после тихого сохранения): ключи строк
 * и введённый текст остаются, новым тирам и элементам достаются id сервера,
 * отправленная картинка больше не переотправляется.
 */
export function rebaseDraft(
  local: TemplateDraft,
  sent: TemplateDraft,
  saved: Template,
): TemplateDraft {
  const tierIds = usesTiers(sent) ? assignedIds(sent.tiers, saved.tiers) : new Map();
  const itemIds = assignedIds(sent.items, saved.items);
  const sentImages = new Map(sent.items.map((item) => [item.key, item.imageId]));
  const savedItems = new Map(saved.items.map((item) => [item.id, item]));

  return {
    ...local,
    tiers: local.tiers.map((tier) => {
      const id = tier.id ?? tierIds.get(tier.key);
      return id === tier.id ? tier : { ...tier, id };
    }),
    items: local.items.map((item) => {
      const id = item.id ?? itemIds.get(item.key);
      let next = id === item.id ? item : { ...item, id };
      const sentImage = sentImages.get(item.key);
      if (id && item.imageId && sentImage === item.imageId) {
        const rest: DraftItem = { ...next };
        delete rest.imageId;
        const imageUrl = savedItems.get(id)?.imageUrl ?? item.imageUrl;
        next = { ...rest, ...(imageUrl ? { imageUrl } : {}) };
      } else if (id && !next.imageId && !next.imageUrl) {
        // Постер нового элемента из каталога выдаёт сервер.
        const imageUrl = savedItems.get(id)?.imageUrl;
        if (imageUrl) next = { ...next, imageUrl };
      }
      return next;
    }),
  };
}

export function readinessFromDraft(draft: TemplateDraft): ReadinessInput {
  return {
    title: draft.title,
    tiers: usesTiers(draft) ? draft.tiers.map((tier) => ({ name: tier.name })) : [],
    items: draft.items.map((item) => ({
      title: item.title,
      // Постер элемента из каталога проверяет сервер (422 items.image).
      hasImage: Boolean(item.imageId || item.imageUrl || item.mediaObjectId),
    })),
  };
}

/** Ключ подсветки поля: `"items.title:2"`, без индекса — просто `field`. */
export function fieldErrorKey(details?: { field?: string; index?: number }): string {
  if (!details?.field) return "";
  return details.index === undefined
    ? details.field
    : `${details.field}:${details.index}`;
}

function missingFieldLabel(issue: { field: string; index?: number }): string {
  const n = issue.index === undefined ? "" : ` ${issue.index + 1}`;
  switch (issue.field) {
    case "title":
      return tr("название", "title");
    case "items":
      return tr("элементы", "items");
    case "items.title":
      return tr(`название элемента${n}`, `item${n} title`);
    case "items.image":
      return tr(`картинку элемента${n}`, `item${n} image`);
    case "tiers.name":
      return tr(`название тира${n}`, `tier${n} name`);
    default:
      return issue.field;
  }
}

/** Сообщение о том, чего не хватает для публикации (по `templatePublishIssues`). */
export function missingFieldsText(issues: { field: string; index?: number }[]): string {
  return `${tr("Заполните", "Fill in")}: ${issues.map(missingFieldLabel).join(", ")}`;
}

/** Сдвиг на одну позицию; за границей — тот же массив. */
export function moveEntry<T>(list: readonly T[], index: number, delta: -1 | 1): T[] {
  const target = index + delta;
  if (index < 0 || index >= list.length || target < 0 || target >= list.length) {
    return [...list];
  }
  const next = [...list];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

export const LIMITS = {
  title: 150,
  description: 2000,
  tiersMin: 1,
  tierName: 30,
  itemTitle: 150,
} as const;

/** Without the subscription a template may not grow over the free size, or its own bigger one. */
export function templateLimits(
  withoutUltimate: boolean,
  saved: Pick<Template, "items" | "tiers">,
): { items: number; tiers: number } {
  return withoutUltimate
    ? { items: Math.max(50, saved.items.length), tiers: Math.max(10, saved.tiers.length) }
    : { items: 100, tiers: 20 };
}

/**
 * The limits above come from the saved size, so saving fewer items or tiers gives the places up:
 * a removed item could not be replaced.
 */
export function losesPlaces(
  withoutUltimate: boolean,
  draft: Pick<TemplateDraft, "items" | "tiers">,
  saved: Pick<Template, "items" | "tiers">,
): boolean {
  if (!withoutUltimate) return false;
  const fewer = (now: number, before: number, free: number) =>
    before > free && now < before;
  return (
    fewer(draft.items.length, saved.items.length, 50) ||
    fewer(draft.tiers.length, saved.tiers.length, 10)
  );
}

export const NEW_TIER_COLOR = "#7fbfff";

export function newTier(): DraftTier {
  return {
    key: crypto.randomUUID(),
    name: tr("Новый тир", "New tier"),
    color: NEW_TIER_COLOR,
  };
}
