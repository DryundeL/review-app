import { plural, tr } from "../../../shared/i18n/index.ts";

const HOUR = 60 * 60 * 1000;

/** Hours up to a day, then days. Text only: whether a battle has ended is told by the server. */
export function timeLeftText(endsAt: string, now: number): string {
  const hours = (Date.parse(endsAt) - now) / HOUR;
  if (hours <= 1) return tr("До конца меньше часа", "Less than an hour left");
  if (hours <= 24) {
    const count = Math.ceil(hours);
    const unit = plural(count, ["час", "часа", "часов"], ["hour", "hours"]);
    return tr(`До конца: ${count} ${unit}`, `${count} ${unit} left`);
  }
  const count = Math.round(hours / 24);
  const unit = plural(count, ["день", "дня", "дней"], ["day", "days"]);
  return tr(`До конца: ${count} ${unit}`, `${count} ${unit} left`);
}
