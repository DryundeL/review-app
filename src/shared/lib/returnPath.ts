const MAX_LENGTH = 200;
/** Только путь этого приложения: один ведущий `/`, без схемы, хоста, пробелов и `\`. */
const SAFE_PATH = /^\/(?![/\\])[A-Za-z0-9\-._~/?=&%]*$/;

/**
 * Куда вернуть после входа. null — путь небезопасен (open redirect) или ведёт снова на вход.
 */
export function safeReturnPath(raw: string | null | undefined): string | null {
  if (!raw || raw.length > MAX_LENGTH || !SAFE_PATH.test(raw)) return null;
  if (raw === "/profile" || raw.startsWith("/profile?")) return null;
  return raw;
}

/** Ссылка на вход с возвратом на `returnTo`. */
export function loginPath(returnTo: string): string {
  const safe = safeReturnPath(returnTo);
  return safe ? `/profile?next=${encodeURIComponent(safe)}` : "/profile";
}
