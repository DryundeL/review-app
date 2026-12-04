import type { Format } from "@/entities/list";
import { tr } from "@/shared/i18n";

export function formatLabel(format: Format): string {
  switch (format) {
    case "tiers":
      return tr("Тир-лист", "Tier list");
    // «Топ» — общее название результата, поэтому формат по местам — «Рейтинг».
    case "ranked":
      return tr("Рейтинг", "Ranking");
    case "collection":
      return tr("Подборка", "Collection");
  }
}
