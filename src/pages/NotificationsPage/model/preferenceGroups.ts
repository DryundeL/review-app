import type { NotificationSettingItem } from "../../../entities/settings/model/types.ts";
import { tr } from "../../../shared/i18n/index.ts";

export type PreferenceGroup = {
  key: string;
  title: string;
  items: NotificationSettingItem[];
};

/** Порядок групп и типов задаёт фронт; незнакомые типы — в конец, в «Другое». */
export function groupPreferences(
  items: readonly NotificationSettingItem[],
): PreferenceGroup[] {
  const layout = [
    {
      key: "reviews",
      title: tr("Обзоры", "Reviews"),
      names: ["like", "comment", "comment_reply"],
    },
    {
      key: "tops",
      title: tr("Топы и битвы", "Tops and battles"),
      names: ["list_like", "battle_vote"],
    },
    {
      key: "follows",
      title: tr("Подписки", "Follows"),
      names: ["follow", "follow_request", "follow_approved"],
    },
    {
      key: "achievements",
      title: tr("Достижения", "Achievements"),
      names: ["achievement"],
    },
  ];
  const known = new Set(layout.flatMap((group) => group.names));
  return [
    ...layout.map(({ key, title, names }) => ({
      key,
      title,
      items: names.flatMap((name) => items.filter((item) => item.name === name)),
    })),
    {
      key: "other",
      title: tr("Другое", "Other"),
      items: items.filter((item) => !known.has(item.name)),
    },
  ].filter((group) => group.items.length > 0);
}
