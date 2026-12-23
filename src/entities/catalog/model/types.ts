import type { MediaType } from "../../../shared/types/media.ts";

/** Жанр, у которого есть своя страница в каталоге. */
export type CatalogGenre = { genre: string; slug: string; count: number };

export type CatalogSection = {
  type: MediaType;
  count: number;
  genres: CatalogGenre[];
};

export type CatalogWork = {
  id: string;
  type: MediaType;
  title: string;
  posterUrl?: string;
  releaseYear?: number;
  rating?: number;
};

export type CatalogPage = {
  type: MediaType;
  genre?: CatalogGenre;
  genres: CatalogGenre[];
  count: number;
  page: number;
  pages: number;
  items: CatalogWork[];
};
