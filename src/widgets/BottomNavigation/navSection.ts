/** Разделы меню и пути, которые к ним относятся: сам путь и всё, что вложено в него. */
const SECTION_ROOTS = {
  "/search": ["/search"],
  "/catalog": ["/catalog", "/media-objects"],
  "/lists": ["/lists", "/my-lists", "/list-templates", "/list-results"],
  "/battles": ["/battles"],
  "/notifications": ["/notifications"],
  "/profile": ["/profile"],
} as const;

export type NavSection = "/" | keyof typeof SECTION_ROOTS;

/** Раздел, которому принадлежит страница, — его подсвечивает боковое меню. */
export function activeSection(pathname: string): NavSection | null {
  if (pathname === "/") return "/";
  for (const [section, roots] of Object.entries(SECTION_ROOTS)) {
    if (roots.some((root) => pathname === root || pathname.startsWith(`${root}/`)))
      return section as NavSection;
  }
  return null;
}

/** Вкладка на телефоне: каталог, топы и битвы открываются с экрана поиска. */
export function activeTab(pathname: string): NavSection | null {
  const section = activeSection(pathname);
  return section === "/catalog" || section === "/lists" || section === "/battles"
    ? "/search"
    : section;
}
