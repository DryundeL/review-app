/** Анонимный id гостя для подсчёта просмотров (`X-Visitor-Id`). Не связан с аккаунтом. */
const STORAGE_KEY = "rh-visitor-id";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type VisitorStorage = Pick<Storage, "getItem" | "setItem">;

export function isVisitorId(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

/** Берёт сохранённый id или создаёт новый; без хранилища id живёт только в памяти вкладки. */
export function readOrCreateVisitorId(
  storage: VisitorStorage | null,
  generate: () => string,
): string | null {
  try {
    const stored = storage?.getItem(STORAGE_KEY);
    if (isVisitorId(stored)) return stored;
  } catch {
    // Хранилище недоступно — создаём id на сессию вкладки.
  }

  let created: string;
  try {
    created = generate();
  } catch {
    return null;
  }
  if (!isVisitorId(created)) return null;

  try {
    storage?.setItem(STORAGE_KEY, created);
  } catch {
    // Остаётся в памяти вкладки.
  }
  return created;
}

let cached: string | null = null;

export function getVisitorId(): string | null {
  if (cached) return cached;
  if (typeof crypto === "undefined" || typeof crypto.randomUUID !== "function") return null;
  let storage: VisitorStorage | null = null;
  try {
    storage = typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    storage = null;
  }
  cached = readOrCreateVisitorId(storage, () => crypto.randomUUID());
  return cached;
}
