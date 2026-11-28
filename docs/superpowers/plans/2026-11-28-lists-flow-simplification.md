# Упрощение флоу топов — план реализации

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Топ публикуется в один шаг, на чужом топе видны только «собрать свой / 👍👎 /
комментарии», у автора — максимум две кнопки и «⋯», плюс подсказки в точках действия.

**Architecture:** Только фронт. Цепочка `createResult → saveResult → publishList`
выносится в чистую, тестируемую функцию с внедрёнными зависимостями
(`features/manage-list/model`). Расстановка с публикацией становится общим компонентом
фичи `manage-list` и используется на страницах шаблона и чужого топа. «⋯» — список
действий в существующем `Modal` (на мобиле он уже нижняя шторка).

**Tech Stack:** React 19, react-router 7, TanStack Query, Radix Dialog/vaul (`Modal`),
`node --test` для model-файлов, `server/*.test.mjs` для SSR.

**Spec:** `docs/superpowers/specs/2026-11-28-lists-flow-simplification-design.md`

## Global Constraints

- Никаких изменений в `review-api`, URL-ах и контракте API.
- Model-файлы, которые гоняет `node --test`, импортируют только относительными путями
  с расширением `.ts` (без `@/`); ошибки API — через структурный тип, как `ErrorLike`
  в `features/manage-list/model/errorMessage.ts`.
- Новые `*.test.ts` должны попадать в глоб скрипта `test` в `package.json`
  (`src/features/manage-list/model/*.test.ts` и `src/entities/list/model/*.test.ts`
  уже там).
- Перед `npm run test:ssr` всегда `npm run build`. SSR-тесты проверяют тексты UI.
- Коммиты на английском, прямо в `main`, с push; в конце сообщения
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Тексты (дословно из спеки): «Собрать свой вариант», «Войти и собрать свой»,
  «Опубликовать», «Готово — расставить», «Только по ссылке», «Поделиться»,
  «Создать топ», «По готовому шаблону», «Свой набор с нуля»,
  «Топ сохранён как черновик», «Открыть черновик».

## Review Focus

1. Публикация с пустой раскладкой или пустым названием — ни одного запроса, понятное
   сообщение в модалке (Task 1, тесты `NotReady`).
2. Шаблон изменился между загрузкой и публикацией — `saveResult` падает 422 по
   `entries`: черновик не теряется, ведём в редактор, повторного `createResult` нет
   (Task 1 + Task 4).
3. Двойной клик / повторное нажатие «Опубликовать» во время запроса или после частичного
   сбоя — не плодит черновики (Task 4: кнопка заблокирована при `pending` и при
   `DraftLeftBehind`).
4. Clipboard недоступен (Telegram WebView, http) — «Поделиться» показывает ссылку текстом
   (Task 6).
5. «Собрать свой вариант» на топе, чей шаблон скрыт или не загрузился — сообщение вместо
   пустой доски (Task 7).

---

### Task 1: Цепочка публикации расстановки

**Files:**
- Create: `src/features/manage-list/model/publishArrangement.ts`
- Test: `src/features/manage-list/model/publishArrangement.test.ts`

**Interfaces:**
- Consumes: `entriesFromLayout`, `carryLayout`, `type Layout` из
  `../../../entities/list/model/layout.ts`; `resultPublishIssues` из
  `../../../entities/list/model/readiness.ts`; типы `Result`, `Template`, `Visibility`
  из `../../../entities/list/model/types.ts`; `ResultInput` — тип из
  `entities/list/api/listsApi.ts` (если импорт тянет `@/`, объявить локально
  структурно-совместимый тип).
- Produces:
  ```ts
  export type ArrangementDeps = {
    createResult(templateId: string): Promise<Result>;
    saveResult(id: string, input: ResultInput): Promise<Result>;
    publishResult(id: string, revision: number, visibility: Visibility): Promise<Result>;
  };
  export type PublishArrangementInput = {
    template: Pick<Template, "id" | "tiers">;
    layout: Layout;
    title: string;
    visibility: Visibility;
  };
  export class NotReady extends Error { readonly field: "title" | "entries" }
  /** Черновик создан, но до публикации не дошли. */
  export class DraftLeftBehind extends Error { readonly resultId: string; readonly cause: unknown }
  export function publishArrangement(deps: ArrangementDeps, input: PublishArrangementInput): Promise<Result>;
  ```

- [ ] **Step 1: Написать падающие тесты** (фейковые `deps` пишут вызовы в массив)

  - `"публикует: create → save с entries и title → publish с revision из save"` —
    `calls` равен `["create:T", "save:R", "publish:R:2:unlisted"]`, в `save` переданы
    `title: "Мой топ"` (обрезанный от `"  Мой топ "`), `description` из созданного
    результата, `entries` непустые; возвращён результат `publishResult`.
  - `"пустое название → NotReady('title'), запросов нет"` — `calls` пуст.
  - `"пустая раскладка → NotReady('entries'), запросов нет"`.
  - `"createResult упал → исходная ошибка, не DraftLeftBehind"`.
  - `"saveResult упал → DraftLeftBehind с resultId созданного"`.
  - `"publishResult упал → DraftLeftBehind с resultId"`, `cause` — исходная ошибка.
  - `"у созданного нет revision → DraftLeftBehind, save не вызывается"`.

- [ ] **Step 2: Запустить — падают**

  Run: `node --experimental-strip-types --test src/features/manage-list/model/publishArrangement.test.ts`
  Expected: FAIL, модуль не найден.

- [ ] **Step 3: Реализовать `publishArrangement`**

  Порядок: `title.trim()`; проверка `resultPublishIssues(title, entriesFromLayout(layout, template.tiers))`
  до любых запросов (первая проблема → `NotReady`); `createResult(template.id)`;
  `entriesFromLayout(carryLayout(layout, created), created.tiers)`; `saveResult`;
  `publishResult(id, saved.revision, visibility)`. Всё после `createResult` в
  `try/catch` → `DraftLeftBehind`. `saved.revision === undefined` → `DraftLeftBehind`.

- [ ] **Step 4: Тесты проходят**

  Run: та же команда. Expected: PASS (7 тестов).

- [ ] **Step 5: Commit** — `feat(lists): add one-step arrangement publishing chain`

---

### Task 2: Раскладка кнопок автора

**Files:**
- Create: `src/features/manage-list/model/ownerActionLayout.ts`
- Test: `src/features/manage-list/model/ownerActionLayout.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type OwnerActionId =
    | "edit" | "publish" | "share" | "toggleVisibility" | "unpublish" | "copy" | "delete";
  export function ownerActionLayout(
    status: "draft" | "published",
    visibility: "public" | "unlisted",
  ): { primary: OwnerActionId[]; more: OwnerActionId[] };
  export function toggleVisibilityLabel(visibility: "public" | "unlisted"): string;
  ```

- [ ] **Step 1: Падающие тесты**
  - draft → `{ primary: ["edit", "publish"], more: ["copy", "delete"] }`.
  - published → `{ primary: ["edit", "share"], more: ["toggleVisibility", "unpublish", "copy", "delete"] }`.
  - `toggleVisibilityLabel("public") === "Только по ссылке"`,
    `toggleVisibilityLabel("unlisted") === "Показать всем"`.
- [ ] **Step 2: Run** `node --experimental-strip-types --test src/features/manage-list/model/ownerActionLayout.test.ts` → FAIL.
- [ ] **Step 3: Реализовать** (две константы по статусу).
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** — `feat(lists): define owner action layout`

---

### Task 3: Тексты подсказок

**Files:**
- Create: `src/entities/list/model/hints.ts`
- Test: `src/entities/list/model/hints.test.ts`
- Modify: `src/entities/list/index.ts` — экспорт `arrangeHint`, `FORMAT_HINTS`.

**Interfaces:**
- Produces:
  ```ts
  export const FORMAT_HINTS: Record<Format, string>;
  export function arrangeHint(format: Format, placed: boolean): string;
  ```
  Значения:
  - `FORMAT_HINTS.tiers = "Раскладываете по уровням S, A, B…"`,
    `.ranked = "Выстраиваете по местам от 1-го"`,
    `.collection = "Просто собираете любимое"`.
  - `arrangeHint(f, false)`: tiers — `"Перетащите элементы в тиры"`, ranked —
    `"Перетащите элементы по местам"`, collection — `"Перетащите элементы в подборку"`.
  - `arrangeHint(_, true) === "Расстановку видите только вы, пока не опубликуете"`.

- [ ] **Step 1: Тест на все три формата × placed**.
- [ ] **Step 2: Run** `node --experimental-strip-types --test src/entities/list/model/hints.test.ts` → FAIL.
- [ ] **Step 3: Реализовать.**
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** — `feat(lists): add arrangement and format hints`

---

### Task 4: Компонент «расставить и опубликовать»

**Files:**
- Create: `src/features/manage-list/ui/ArrangeAndPublish.tsx`
- Create: `src/features/manage-list/ui/ArrangeAndPublish.css` (перенести стили
  `.list-page__arrange`, `.list-page__cta*`, `.list-page__error` из
  `pages/ListTemplatePage/ui/ListTemplatePage.css`, переименовав в `arrange-publish__*`)
- Modify: `src/features/manage-list/index.ts` — экспорт `ArrangeAndPublish`.
- Modify: `src/pages/ListTemplatePage/ui/ListTemplatePage.tsx` — `TemplateArrange` →
  `ArrangeAndPublish`; гостевая кнопка `CreateResultButton` → текст «Войти и собрать свой».
- Delete: `src/pages/ListTemplatePage/ui/TemplateArrange.tsx`
- Modify: `src/features/manage-list/ui/CreateResultButton.tsx` — гостевой текст
  «Войти и собрать свой».
- Modify: `server/ssr.test.mjs:227` — ожидать «Войти и собрать свой».

**Interfaces:**
- Consumes: `publishArrangement`, `NotReady`, `DraftLeftBehind` (Task 1); `arrangeHint`
  (Task 3); `LayoutEditor`; `Modal`; `useUnsavedChangesGuard` из `@/shared/hooks`.
- Produces: `export function ArrangeAndPublish(props: { template: Template }): JSX.Element`

Поведение:
- Над редактором — `arrangeHint(template.format, placed)`.
- «Опубликовать» открывает `Modal title="Опубликовать топ"`: `Input` «Название»
  (предзаполнено `template.title`, `maxLength={150}` — локальная константа
  `TITLE_MAX`; `LIMITS` из слоя pages фиче импортировать нельзя),
  радио «Кто увидит» Всем / По ссылке, [Отмена] [Опубликовать].
- `useMutation` над `publishArrangement` с реальными `createResult`, `saveResult`,
  `(id, rev, vis) => publishList("results", id, rev, vis)`. Успех → invalidate
  `["lists"]`, `navigate("/list-results/:id")`.
- Ошибки в модалке: `NotReady("title")` → «Введите название»; `NotReady("entries")` →
  «Разложите хотя бы один элемент»; `DraftLeftBehind` → «Топ сохранён как черновик» +
  `<Link>` «Открыть черновик» на `/list-results/:id/edit`, кнопка «Опубликовать»
  заблокирована навсегда; прочее `ApiError` → `createResultMessage`.
- Кнопки заблокированы при `isPending`.
- `useUnsavedChangesGuard(placed && !save.isSuccess)`.

- [ ] **Step 1: Реализовать компонент, перевести страницу шаблона, удалить `TemplateArrange`.**
- [ ] **Step 2: `npm run lint && npx tsc -b`** → без ошибок.
- [ ] **Step 3: Обновить SSR-ожидание, `npm run build && npm run test:ssr`** → PASS.
- [ ] **Step 4: Проверка в браузере** (preview): открыть шаблон, разложить, опубликовать
  → попадаем на страницу топа со статусом «опубликован»; с пустой раскладкой → текст
  «Разложите хотя бы один элемент».
- [ ] **Step 5: Commit** — `feat(lists): publish own top from template in one step`

---

### Task 5: Лист действий «⋯» и диалог жалобы

**Files:**
- Create: `src/shared/ui/ActionSheet/ActionSheet.tsx`, `ActionSheet.css`, `index.ts`
- Modify: `src/shared/ui/index.ts` — экспорт `ActionSheet`, `type SheetAction`.
- Modify: `src/features/report-list/ui/ReportListControl.tsx` — выделить
  `ReportListDialog`; `ReportListControl` оставить обёрткой (кнопка + диалог), чтобы
  прочие места не сломались.
- Modify: `src/features/report-list/index.ts` — экспорт `ReportListDialog`.

**Interfaces:**
- Produces:
  ```ts
  export type SheetAction =
    | { id: string; label: string; onSelect: () => void; danger?: boolean; disabled?: boolean }
    | { id: string; label: string; to: string };
  export function ActionSheet(props: { label?: string; title: string; actions: SheetAction[] }): JSX.Element;
  // Кнопка-триггер «⋯» (aria-label = label ?? "Ещё действия", aria-haspopup="dialog")
  // + Modal со списком кнопок/ссылок; выбор пункта закрывает Modal и потом вызывает onSelect.
  export function ReportListDialog(props: {
    kind: ListKind; id: string; open: boolean; onOpenChange(open: boolean): void;
  }): JSX.Element;
  ```

- [ ] **Step 1: Реализовать `ActionSheet`** (пустой `actions` → ничего не рендерить).
- [ ] **Step 2: Выделить `ReportListDialog`** без изменения логики жалобы; гость в
  диалоге видит текущее «войти» поведение.
- [ ] **Step 3: `npm run lint && npx tsc -b`** → чисто.
- [ ] **Step 4: Commit** — `feat(ui): add action sheet and standalone report dialog`

---

### Task 6: Кнопки автора

**Files:**
- Modify: `src/features/manage-list/ui/OwnerActions.tsx`, `OwnerActions.css`

**Interfaces:**
- Consumes: `ownerActionLayout`, `toggleVisibilityLabel` (Task 2); `ActionSheet` (Task 5).

Поведение:
- `primary` — обычные кнопки: «Редактировать» (secondary), «Опубликовать» (primary,
  текущая модалка публикации), «Поделиться» (primary).
- `more` — в `ActionSheet` с теми же мутациями; «Удалить» — `danger`, открывает
  текущий диалог подтверждения.
- «Поделиться»: `navigator.clipboard.writeText(new URL(`/list-${kind}/${id}`, location.origin).href)`;
  успех → строка «Ссылка скопирована» на 2 с; нет `navigator.clipboard` или ошибка →
  показать ссылку в `<Input readOnly>` с автоселектом.

- [ ] **Step 1: Переписать рендер на `ownerActionLayout`**, мутации не трогать.
- [ ] **Step 2: `npm run lint && npx tsc -b`** → чисто.
- [ ] **Step 3: Браузер**: черновик — видны «Редактировать», «Опубликовать», «⋯»
  (Копировать, Удалить); опубликованный — «Редактировать», «Поделиться», «⋯» (4 пункта);
  «Поделиться» копирует ссылку.
- [ ] **Step 4: Commit** — `feat(lists): collapse owner actions into a menu`

---

### Task 7: Страница чужого топа

**Files:**
- Modify: `src/pages/ListResultPage/ui/ListResultPage.tsx`, `ListResultPage.css`
- Modify: `server/ssr.test.mjs:231` — вместо «Составить свой топ по этому шаблону»
  проверять отсутствие «Собрать свой вариант» (у фикстуры `canCreateOwn: false`) и
  отсутствие строки «По шаблону».

**Interfaces:**
- Consumes: `ArrangeAndPublish` (Task 4), `ActionSheet`, `ReportListDialog` (Task 5),
  `useTemplateQuery(arranging ? template.id : undefined, profile?.id ?? null)` из
  `@/entities/list` (без id хук не делает запрос — `enabled: Boolean(id)`).

Поведение:
- Удалить блок `result-page__source` и `ReportListControl` из строки автора.
- Для не-автора справа от автора `ActionSheet` с пунктами: «Шаблон «{title}»»
  (`to`, только при `canCreateOwn && template.id`), «Пожаловаться» (открывает
  `ReportListDialog`; гостю — тоже, диалог сам предложит войти).
- Под доской один ряд: голосование `ResultVote` (только `isOpen && profile && !isOwn`)
  и кнопка «Собрать свой вариант» (`canCreateOwn && template.id && !isOwn`). Гость →
  ссылка «Войти и собрать свой» на `/profile`.
- Клик → `arranging = true` → загрузка шаблона → `ArrangeAndPublish`. Загрузка —
  «Загрузка…»; ошибка или `!template.canCreateResult` → «Этот набор сейчас недоступен».
- Удалить вызов `CreateResultButton` со страницы.

- [ ] **Step 1: Реализовать.**
- [ ] **Step 2: `npm run lint && npx tsc -b`** → чисто.
- [ ] **Step 3: SSR-тест обновить, `npm run build && npm run test:ssr`** → PASS.
- [ ] **Step 4: Браузер**: чужой топ — видны доска, 👍👎, «Собрать свой вариант»,
  комментарии; «⋯» — шаблон и жалоба; «Собрать свой вариант» раскрывает расстановку,
  публикация ведёт на новый топ.
- [ ] **Step 5: Commit** — `feat(lists): focus foreign top page on build, vote, comment`

---

### Task 8: Редактор шаблона — «Готово — расставить»

**Files:**
- Modify: `src/pages/ListTemplateEditorPage/ui/ListTemplateEditorPage.tsx` (футер
  ~строки 480–520), `ListTemplateEditorPage.css`

Поведение (только при `auto`, т. е. черновик):
- Радио «Кто увидит» → один чекбокс «Только по ссылке» (тот же стейт `visibility`).
- Кнопка «Готово — расставить» (во время запроса «Публикуем…»), вызывает текущий
  `publish()`; он уже ведёт на `/list-templates/:id`, где владелец видит
  `ArrangeAndPublish`.
- Под кнопкой `muted`: public — «Набор станет доступен другим — они смогут собрать по
  нему свой топ»; unlisted — «Набор будет доступен по ссылке — по нему можно будет
  собрать свой топ».
- Опубликованный шаблон — футер без изменений.

- [ ] **Step 1: Реализовать.**
- [ ] **Step 2: `npm run lint && npx tsc -b`** → чисто.
- [ ] **Step 3: Браузер**: новый шаблон → заполнить → «Готово — расставить» → страница
  шаблона с расстановкой.
- [ ] **Step 4: Commit** — `feat(lists): go straight to arranging after template publish`

---

### Task 9: Вход «Создать топ» и тексты раздела

**Files:**
- Create: `src/pages/ListsPage/ui/CreateTopModal.tsx`
- Modify: `src/pages/ListsPage/ui/ListsPage.tsx`
- Modify: `src/pages/MyListsPage/ui/MyListsPage.tsx`,
  `src/pages/MyListsPage/ui/CreateTemplateModal.tsx`
- Modify: `src/widgets/BottomNavigation/CreateMenu.tsx:18` — «Топ» ведёт на
  `/lists?create=1`.

**Interfaces:**
- Consumes: `FORMAT_HINTS` (Task 3), `Modal`.
- Produces: `CreateTopModal(props: { open: boolean; onOpenChange(open: boolean): void })`

Поведение:
- `CreateTopModal` (title «Создать топ»): две крупные кнопки-карточки
  «По готовому шаблону» (подпись «Выберите набор и расставьте по-своему») →
  `/lists?tab=templates`; «Свой набор с нуля» (подпись «Соберите элементы — и сразу
  расставите») → `/my-lists?create=template` (гостю — `/profile`).
- `ListsPage`: в шапке кнопка «Создать топ» (для всех; гость тоже, модалка ведёт на вход);
  `?create=1` открывает модалку при загрузке и удаляется из URL при закрытии (как
  `create=template` в `MyListsPage`). `ListsHint` на «Топах» без кнопки:
  «Тир-листы, рейтинги и подборки пользователей. Понравился — соберите свой вариант».
  На «Шаблонах»: «Откройте набор и расставьте элементы по-своему».
  Пустое состояние «Топов»: кнопка «Создать топ» вместо «К шаблонам».
- `MyListsPage`: «Составить топ» и «Создать шаблон» заменить одной «Создать топ» →
  `/lists?create=1`; пустые состояния — то же.
- `CreateTemplateModal`: заголовок «Свой набор»; intro: «Соберите произведения, затем
  расставьте их — получится ваш топ. По набору смогут собрать свой и другие»; рядом с
  каждым форматом — `FORMAT_HINTS[format]` мелким текстом.

- [ ] **Step 1: Реализовать.**
- [ ] **Step 2: `npm run lint && npx tsc -b`** → чисто.
- [ ] **Step 3: `npm run build && npm run test:ssr`** → PASS (навигационные тесты не
  ссылаются на путь «Топ»; если ссылаются — обновить ожидание).
- [ ] **Step 4: Браузер**: «Создать топ» → оба пути открываются; меню «Добавить → Топ»
  открывает ту же модалку.
- [ ] **Step 5: Commit** — `feat(lists): single "create top" entry with guided choice`

---

### Task 10: Финальная проверка

- [ ] **Step 1:** `npm test` → все PASS (включая 3 новых model-теста).
- [ ] **Step 2:** `npm run build && npm run test:ssr` → PASS.
- [ ] **Step 3:** Сквозной сценарий в браузере на мобильном размере (`resize_window
  mobile`): чужой топ → «Собрать свой вариант» → опубликовать; с нуля → набор →
  «Готово — расставить» → опубликовать; автор → «⋯» → снять с публикации.
- [ ] **Step 4:** `git push origin main`.
