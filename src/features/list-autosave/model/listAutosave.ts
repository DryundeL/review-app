import { ApiError } from "../../../shared/api/errors.ts";
import { tr } from "../../../shared/i18n/index.ts";

export type AutosaveState<D, S> = {
  draft: D;
  saved: S;
  dirty: boolean;
  saving: boolean;
  conflict: boolean;
  error: ApiError | null;
};

type Options<D, S> = {
  auto: boolean;
  delayMs?: number;
  /**
   * Правки пришли во время запроса: перенести в локальный draft то, что выдал сервер
   * (например, id новых тиров), чтобы следующий PUT не создал их повторно.
   */
  rebase?: (local: D, sent: D, saved: S) => D;
};

const DEFAULT_DELAY_MS = 1500;

function toApiError(error: unknown): ApiError {
  return error instanceof ApiError
    ? error
    : new ApiError(
        0,
        "UNKNOWN",
        tr(
          "Не удалось сохранить. Повторите попытку.",
          "Could not save. Please try again.",
        ),
      );
}

export class ListAutosave<D, S extends { revision?: number }> {
  private state: AutosaveState<D, S>;
  private listeners = new Set<() => void>();
  private inflight: Promise<void> | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  // Таймер сработал, пока шёл запрос: сохранить сразу после ответа.
  private wantSave = false;
  private version = 0;
  private epoch = 0;
  private disposed = false;
  private held: (draft: D, saved: S) => boolean = () => false;
  private readonly toDraft: (saved: S) => D;
  private readonly saveFn: (revision: number, draft: D) => Promise<S>;
  private readonly auto: boolean;
  private readonly delayMs: number;
  private readonly rebase: ((local: D, sent: D, saved: S) => D) | undefined;

  constructor(
    saved: S,
    toDraft: (saved: S) => D,
    save: (revision: number, draft: D) => Promise<S>,
    opts: Options<D, S>,
  ) {
    this.toDraft = toDraft;
    this.saveFn = save;
    this.auto = opts.auto;
    this.delayMs = opts.delayMs ?? DEFAULT_DELAY_MS;
    this.rebase = opts.rebase;
    this.state = {
      draft: toDraft(saved),
      saved,
      dirty: false,
      saving: false,
      conflict: false,
      error: null,
    };
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  snapshot = (): AutosaveState<D, S> => this.state;

  private set(patch: Partial<AutosaveState<D, S>>) {
    this.state = { ...this.state, ...patch };
    if (!this.disposed) this.listeners.forEach((listener) => listener());
  }

  private clearTimer() {
    clearTimeout(this.timer);
    this.timer = undefined;
  }

  /** While the rule says yes, only an explicit flush saves the draft. */
  holdWhile(rule: (draft: D, saved: S) => boolean) {
    this.held = rule;
  }

  private sendUnlessHeld() {
    if (!this.held(this.state.draft, this.state.saved)) this.send().catch(() => {});
  }

  change(patch: Partial<D>) {
    if (this.disposed) return;
    this.version++;
    // Пока конфликт не снят, ошибка (например, REBASE_MISMATCH) определяет, что предложить.
    const error = this.state.conflict ? this.state.error : null;
    this.set({ draft: { ...this.state.draft, ...patch }, dirty: true, error });
    this.schedule();
  }

  private schedule() {
    if (!this.auto || this.disposed || this.state.conflict || !this.state.dirty) return;
    this.clearTimer();
    this.timer = setTimeout(() => {
      this.timer = undefined;
      if (this.inflight) {
        this.wantSave = true;
        return;
      }
      this.sendUnlessHeld();
    }, this.delayMs);
  }

  private send(): Promise<void> {
    if (this.inflight) return this.inflight;
    this.clearTimer();
    this.wantSave = false;
    const request: Promise<void> = this.perform().then(
      () => {
        if (this.inflight === request) this.inflight = null;
        this.followUp();
      },
      (error: unknown) => {
        if (this.inflight === request) this.inflight = null;
        throw error;
      },
    );
    this.inflight = request;
    return request;
  }

  private async perform(): Promise<void> {
    const { saved, draft } = this.state;
    const version = this.version;
    const epoch = this.epoch;
    this.set({ saving: true, error: null });
    try {
      const revision = saved.revision;
      if (revision === undefined) {
        throw new ApiError(
          0,
          "NO_REVISION",
          tr("Нет ревизии для сохранения.", "No revision to save."),
        );
      }
      const result = await this.saveFn(revision, draft);
      if (epoch !== this.epoch) return;
      const unchanged = version === this.version;
      let nextDraft: D;
      try {
        // С rebase локальный draft сохраняется и после тихого сохранения:
        // ключи строк и введённый текст не заменяются нормализованным ответом.
        nextDraft = this.rebase
          ? this.rebase(this.state.draft, draft, result)
          : unchanged
            ? this.toDraft(result)
            : this.state.draft;
      } catch {
        // Ответ не сопоставился с отправленным draft: следующий PUT мог бы
        // создать элементы повторно. Останавливаемся до reload/overwrite.
        this.clearTimer();
        this.set({
          saved: result,
          dirty: true,
          saving: false,
          conflict: true,
          error: new ApiError(
            0,
            "REBASE_MISMATCH",
            tr(
              "Ответ сервера не совпал с правками. Загрузите актуальную версию.",
              "The server response did not match your edits. Load the latest version.",
            ),
          ),
        });
        return;
      }
      this.set({
        saved: result,
        draft: nextDraft,
        dirty: !unchanged,
        saving: false,
        error: null,
      });
    } catch (cause) {
      if (epoch !== this.epoch) return;
      const error = toApiError(cause);
      const conflict = error.status === 409 && error.code === "REVISION_CONFLICT";
      if (conflict) this.clearTimer();
      this.set({ saving: false, error, conflict });
      throw error;
    }
  }

  // Правки во время запроса: следующий запрос только после ответа.
  private followUp() {
    if (!this.state.dirty || !this.auto || this.disposed || this.state.conflict) return;
    if (this.wantSave) {
      this.wantSave = false;
      this.sendUnlessHeld();
    } else if (this.timer === undefined) {
      this.schedule();
    }
  }

  async flush(): Promise<void> {
    this.clearTimer();
    this.wantSave = false;
    while (!this.disposed) {
      if (this.inflight) await this.inflight;
      if (this.disposed) return;
      if (this.state.conflict) {
        throw (
          this.state.error ??
          new ApiError(
            409,
            "REVISION_CONFLICT",
            tr("Конфликт версий.", "Version conflict."),
          )
        );
      }
      if (!this.state.dirty) return;
      await this.send();
    }
  }

  reload(fresh: S) {
    this.epoch++;
    this.clearTimer();
    this.wantSave = false;
    this.set({
      saved: fresh,
      draft: this.toDraft(fresh),
      dirty: false,
      saving: false,
      conflict: false,
      error: null,
    });
  }

  overwrite(fresh: S): Promise<void> {
    this.epoch++;
    this.inflight = null;
    this.clearTimer();
    this.wantSave = false;
    this.set({ saved: fresh, dirty: true, saving: false, conflict: false, error: null });
    return this.send();
  }

  /** Черновик (auto) с несохранёнными правками сохраняется напоследок, уже без уведомлений. */
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.clearTimer();
    this.wantSave = false;
    if (this.auto && this.state.dirty && !this.state.conflict) void this.finalSave();
  }

  private async finalSave(): Promise<void> {
    try {
      if (this.inflight) await this.inflight;
    } catch {
      // Ошибка уже в состоянии; ниже решаем по нему, слать ли повтор.
    }
    const { draft, saved, dirty, conflict } = this.state;
    if (!dirty || conflict || this.held(draft, saved)) return;
    await this.send().catch(() => {});
  }
}
