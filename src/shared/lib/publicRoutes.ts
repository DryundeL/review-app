/** Общая граница гостевого просмотра для SSR, авторизации и браузерных переходов. */
export function isPublicPath(pathname: string): boolean {
  return (
    pathname === "/" ||
    pathname === "/search" ||
    pathname === "/lists" ||
    pathname === "/battles" ||
    // /battles/new — редактор, а не битва с id «new».
    /^\/battles\/(?!new$)[^/]+$/.test(pathname) ||
    /^\/catalog(?:\/[^/]+){0,2}$/.test(pathname) ||
    /^\/(reviews|profiles|list-templates|list-results)\/[^/]+$/.test(pathname) ||
    /^\/media-objects\/[^/]+\/[^/]+$/.test(pathname)
  );
}

/** Гость читает о подписке без входа, но сервер эту страницу не рендерит. */
export function requiresLogin(pathname: string): boolean {
  return isClientOnlyPath(pathname) && pathname !== "/ultimate";
}

export function isClientOnlyPath(pathname: string): boolean {
  return /^\/(profile|settings|notifications|create|achievements|shop|ultimate|my-lists|battles\/new)$|^\/(reviews|list-templates|list-results)\/[^/]+\/edit$/.test(
    pathname,
  );
}
