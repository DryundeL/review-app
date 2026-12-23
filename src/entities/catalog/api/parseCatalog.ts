import { z } from "zod";
import { unexpectedResponseError } from "../../../shared/api/errors.ts";
import { GENRE_SLUG } from "../../../shared/lib/catalogPath.ts";
import { safeHttpsUrl } from "../../../shared/lib/safeHttpsUrl.ts";
import { isMediaType, type MediaType } from "../../../shared/types/media.ts";
import type {
  CatalogGenre,
  CatalogPage,
  CatalogSection,
  CatalogWork,
} from "../model/types.ts";

const count = z.number().int().nonnegative();
const mediaType = z.custom<MediaType>((value) => isMediaType(value));
const genreSchema = z.object({
  genre: z.string().min(1).max(100),
  slug: z.string().max(100).regex(GENRE_SLUG),
  count,
});

/** Элементы, которых клиент не понимает, пропускаем: новый тип не должен ронять страницу. */
function listOf<T>(schema: z.ZodType<T>) {
  return z.array(z.unknown()).transform((items) =>
    items.flatMap((item) => {
      const parsed = schema.safeParse(item);
      return parsed.success ? [parsed.data] : [];
    }),
  );
}

const genresSchema = listOf<CatalogGenre>(genreSchema);

const workSchema = z
  .object({
    id: z.string().uuid(),
    type: mediaType,
    title: z.string().min(1).max(256),
    posterUrl: z.string().nullish(),
    releaseYear: z.number().int().nullish(),
    averageRating: z.number().min(1).max(10).nullish(),
  })
  .transform(
    ({ id, type, title, posterUrl, releaseYear, averageRating }): CatalogWork => {
      const poster = safeHttpsUrl(posterUrl ?? undefined);
      return {
        id,
        type,
        title,
        ...(poster ? { posterUrl: poster } : {}),
        ...(releaseYear ? { releaseYear } : {}),
        ...(averageRating ? { rating: averageRating } : {}),
      };
    },
  );

const indexSchema = z.object({
  types: listOf<CatalogSection>(
    z.object({ type: mediaType, count, genres: genresSchema }),
  ),
});

const pageSchema = z.object({
  type: mediaType,
  genre: genreSchema.optional(),
  genres: genresSchema,
  count,
  page: z.number().int().positive(),
  pages: z.number().int().positive(),
  items: listOf<CatalogWork>(workSchema),
});

function parse<T>(schema: z.ZodType<T>, text: string): T {
  let payload: unknown;
  try {
    payload = JSON.parse(text) as unknown;
  } catch {
    throw unexpectedResponseError();
  }
  const parsed = schema.safeParse(payload);
  if (!parsed.success) throw unexpectedResponseError();
  return parsed.data;
}

export function parseCatalogIndexText(text: string): CatalogSection[] {
  return parse(indexSchema, text).types;
}

export function parseCatalogGenresText(text: string): CatalogGenre[] {
  return parse(z.object({ genres: genresSchema }), text).genres;
}

export function parseCatalogPageText(text: string): CatalogPage {
  return parse(pageSchema, text);
}
