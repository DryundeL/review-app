import { carryLayout, entriesFromLayout, type Layout } from "../../../entities/list/model/layout.ts";
import { resultPublishIssues } from "../../../entities/list/model/readiness.ts";
import type { Entry, Result, Template, Visibility } from "../../../entities/list/model/types.ts";

/** Тело PUT /list-results/:id; совместимо с `ResultInput` из API (файл тестируется без `@/`). */
type ResultInput = { revision: number; title: string; description: string; entries: Entry[] };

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

/** Публиковать нечего: проверка до любых запросов. */
export class NotReady extends Error {
  readonly field: "title" | "entries";

  constructor(field: "title" | "entries") {
    super(field === "title" ? "Введите название" : "Разложите хотя бы один элемент");
    this.field = field;
  }
}

/** Черновик создан, но до публикации не дошли: повтор создал бы дубль. */
export class DraftLeftBehind extends Error {
  readonly resultId: string;
  readonly cause: unknown;

  constructor(resultId: string, cause?: unknown) {
    super("Топ сохранён как черновик");
    this.resultId = resultId;
    this.cause = cause;
  }
}

/** Свой топ по шаблону одним шагом: создать → сохранить расстановку → опубликовать. */
export async function publishArrangement(
  deps: ArrangementDeps,
  input: PublishArrangementInput,
): Promise<Result> {
  const title = input.title.trim();
  const issue = resultPublishIssues(title, entriesFromLayout(input.layout, input.template.tiers))[0];
  if (issue) throw new NotReady(issue.field === "title" ? "title" : "entries");

  const created = await deps.createResult(input.template.id);
  try {
    if (created.revision === undefined) throw new Error("NO_REVISION");
    const saved = await deps.saveResult(created.id, {
      revision: created.revision,
      title,
      description: created.description,
      entries: entriesFromLayout(carryLayout(input.layout, created), created.tiers),
    });
    if (saved.revision === undefined) throw new Error("NO_REVISION");
    return await deps.publishResult(created.id, saved.revision, input.visibility);
  } catch (cause) {
    throw new DraftLeftBehind(created.id, cause);
  }
}
