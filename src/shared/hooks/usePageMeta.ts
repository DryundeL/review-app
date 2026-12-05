import { useContext, useEffect } from "react";
import { PageMetaContext } from "./pageMetaContext";
import { applyPageMeta, type PageMeta } from "@/shared/lib/pageMeta";

/** Синхронизирует document head с метаданными экрана. `null` — не трогать head. */
export function usePageMeta(meta: PageMeta | null): void {
  const collector = useContext(PageMetaContext);
  if (collector && meta) collector.current = meta;
  const inactive = meta === null;
  const title = meta?.title;
  const description = meta?.description;
  const path = meta?.path;
  const image = meta?.image;
  const noindex = meta?.noindex;
  const type = meta?.type;
  // Строка вместо объекта: эффект не перезапускается от новой ссылки с тем же содержимым.
  const jsonLd = meta?.jsonLd ? JSON.stringify(meta.jsonLd) : undefined;

  useEffect(() => {
    if (inactive) return;
    applyPageMeta({
      title,
      description,
      path,
      image,
      noindex,
      type,
      jsonLd: jsonLd ? (JSON.parse(jsonLd) as Record<string, unknown>) : undefined,
    });
  }, [inactive, title, description, path, image, noindex, type, jsonLd]);
}
