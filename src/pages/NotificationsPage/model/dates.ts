import { intlLocale, tr } from "../../../shared/i18n/index.ts";

export type DayGroup = "today" | "yesterday" | "earlier";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** День в часовом поясе пользователя. Время из будущего (часы отстают) — сегодня. */
export function dayGroup(date: Date, now: Date): DayGroup {
  // Через календарную дату, а не 24 часа: в дни перевода часов сутки другой длины.
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (date >= today) return "today";
  return date >= yesterday ? "yesterday" : "earlier";
}

/** Непустые группы по дням; порядок внутри — как в ответе API. */
export function groupByDay<T extends { createdAt: string }>(
  items: readonly T[],
  now: Date,
): Array<{ day: DayGroup; items: T[] }> {
  const groups: Record<DayGroup, T[]> = { today: [], yesterday: [], earlier: [] };
  for (const item of items) groups[dayGroup(new Date(item.createdAt), now)].push(item);
  return (["today", "yesterday", "earlier"] as const)
    .map((day) => ({ day, items: groups[day] }))
    .filter((group) => group.items.length > 0);
}

export function formatNotificationTime(date: Date, now: Date): string {
  if (Number.isNaN(date.getTime())) return "";
  const locale = intlLocale();
  const age = now.getTime() - date.getTime();
  if (age < MINUTE) return tr("только что", "just now");
  const unit = (value: number, name: "minute" | "hour") =>
    new Intl.NumberFormat(locale, {
      style: "unit",
      unit: name,
      unitDisplay: "short",
    }).format(Math.floor(value));
  if (age < HOUR) return unit(age / MINUTE, "minute");

  const day = dayGroup(date, now);
  if (day === "today") return unit(age / HOUR, "hour");
  if (day === "yesterday") {
    const time = date.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" });
    return `${tr("вчера", "yesterday")}, ${time}`;
  }
  const sameYear = date.getFullYear() === now.getFullYear();
  const text = date.toLocaleDateString(locale, {
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
  });
  // Русский Intl добавляет «3 дек.» и «3 дек. 2025 г.».
  return sameYear ? text.replace(/\.$/, "") : text.replace(/\s*г\.$/, "");
}

export function formatFullDate(date: Date): string {
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(intlLocale(), { dateStyle: "long", timeStyle: "short" });
}
