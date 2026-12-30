/** Общая граница гостевого просмотра для SSR, авторизации и браузерных переходов. */
export function isPublicPath(pathname: string): boolean {
  return (
    pathname === "/" ||
    pathname === "/search" ||
    pathname === "/lists" ||
    pathname === "/battles" ||
    pathname === "/ultimate" ||
    // /battles/new — редактор, а не битва с id «new».
    /^\/battles\/(?!new$)[^/]+$/.test(pathname) ||
    /^\/catalog(?:\/[^/]+){0,2}$/.test(pathname) ||
    /^\/(reviews|profiles|list-templates|list-results)\/[^/]+$/.test(pathname) ||
    /^\/media-objects\/[^/]+\/[^/]+$/.test(pathname)
  );
}

export function isClientOnlyPath(pathname: string): boolean {
  return /^\/(profile|settings|notifications|create|achievements|shop|my-lists|battles\/new)$|^\/(reviews|list-templates|list-results)\/[^/]+\/edit$/.test(
    pathname,
  );
}
