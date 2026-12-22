import { tr } from "../../../shared/i18n/index.ts";
import type { MediaType } from "../../../shared/types/media.ts";
import { visibleTotal } from "./rules.ts";
import type { LibraryEntry, LibraryStatus, ProgressUnit } from "./types.ts";

type Verb = "read" | "play" | "watch";
type Label = readonly [ru: string, en: string];

const READ_TYPES: ReadonlySet<MediaType> = new Set<MediaType>([
  "book",
  "light_novel",
  "manga",
  "manhwa",
  "manhua",
  "comic",
]);

const ACTION_LABELS: Record<LibraryStatus, Record<Verb, Label>> = {
  planned: {
    read: ["Буду читать", "Plan to read"],
    play: ["Буду играть", "Plan to play"],
    watch: ["Буду смотреть", "Plan to watch"],
  },
  in_progress: {
    read: ["Читаю", "Reading"],
    play: ["Играю", "Playing"],
    watch: ["Смотрю", "Watching"],
  },
  completed: {
    read: ["Прочитал", "Read"],
    play: ["Сыграл", "Played"],
    watch: ["Посмотрел", "Watched"],
  },
  dropped: {
    read: ["Брошено", "Dropped"],
    play: ["Брошено", "Dropped"],
    watch: ["Брошено", "Dropped"],
  },
};

const STATUS_NAMES: Record<LibraryStatus, Label> = {
  planned: ["В планах", "Planned"],
  in_progress: ["В процессе", "In progress"],
  completed: ["Завершено", "Completed"],
  dropped: ["Брошено", "Dropped"],
};

const UNIT_NAMES: Record<ProgressUnit, Label> = {
  episodes: ["Серия", "Episode"],
  chapters: ["Глава", "Chapter"],
  pages: ["Страница", "Page"],
};

function verbFor(type: MediaType): Verb {
  if (READ_TYPES.has(type)) return "read";
  return type === "game" ? "play" : "watch";
}

/** Статус от лица пользователя, глагол зависит от типа: «Читаю», «Сыграл». */
export function statusActionLabel(status: LibraryStatus, type: MediaType): string {
  return tr(...ACTION_LABELS[status][verbFor(type)]);
}

/** Нейтральное имя статуса: для вкладок и чужих профилей. */
export function statusName(status: LibraryStatus): string {
  return tr(...STATUS_NAMES[status]);
}

export function progressUnitName(unit: ProgressUnit): string {
  return tr(...UNIT_NAMES[unit]);
}

/** «Серия 7 из 12»; `null`, если показывать нечего. У завершённых счётчика нет. */
export function progressText(entry: LibraryEntry): string | null {
  if (!entry.progressUnit || !entry.progress || entry.status === "completed") return null;
  const current = `${progressUnitName(entry.progressUnit)} ${entry.progress}`;
  const total = visibleTotal(entry);
  return total === null ? current : `${current} ${tr("из", "of")} ${total}`;
}
