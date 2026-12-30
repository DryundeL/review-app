import { z } from "zod";
import { unexpectedResponseError } from "../../../shared/api/errors.ts";
import { safeHttpsUrl } from "../../../shared/lib/safeHttpsUrl.ts";
import { isMediaType, type MediaType } from "../../../shared/types/media.ts";
import { parseMediaObject } from "./parseRemote.ts";
import { parseCountries } from "./parseCatalogDetails.ts";
import type { TitleCandidate, TitleLookup } from "../model/remote.ts";

const candidateSchema = z.object({
  title: z.string().min(1).max(256),
  type: z.custom<MediaType>((value) => isMediaType(value)),
  originalTitle: z.string().max(256).nullish(),
  releaseYear: z.number().int().min(1800).max(2200).nullish(),
  posterUrl: z.string().nullish(),
  countries: z.unknown(),
  source: z.object({ kind: z.string().min(1).max(40), url: z.string() }),
});

const lookupSchema = z.object({
  existing: z.unknown(),
  candidate: candidateSchema.nullish(),
  similar: z.array(z.unknown()).nullish(),
});

export function parseTitleLookupText(text: string): TitleLookup {
  let payload: unknown;
  try {
    payload = JSON.parse(text) as unknown;
  } catch {
    throw unexpectedResponseError();
  }
  const parsed = lookupSchema.safeParse(payload);
  if (!parsed.success) throw unexpectedResponseError();
  const existing = parseMediaObject(parsed.data.existing);
  const candidate =
    !existing && parsed.data.candidate ? toCandidate(parsed.data.candidate) : null;
  if (!existing && !candidate) throw unexpectedResponseError();
  return {
    existing,
    candidate,
    similar: (parsed.data.similar ?? [])
      .map(parseMediaObject)
      .filter((item) => item !== null),
  };
}

function toCandidate(raw: z.infer<typeof candidateSchema>): TitleCandidate {
  const url = safeHttpsUrl(raw.source.url);
  if (!url) throw unexpectedResponseError();
  const posterUrl = safeHttpsUrl(raw.posterUrl);
  return {
    title: raw.title,
    type: raw.type,
    countries: parseCountries(raw.countries),
    source: { kind: raw.source.kind, url },
    ...(raw.originalTitle ? { originalTitle: raw.originalTitle } : {}),
    ...(raw.releaseYear ? { releaseYear: raw.releaseYear } : {}),
    ...(posterUrl ? { posterUrl } : {}),
  };
}
