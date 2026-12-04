import {
  carryLayout,
  entriesFromLayout,
  type Layout,
} from "../../../entities/list/model/layout.ts";
import { resultPublishIssues } from "../../../entities/list/model/readiness.ts";
import type {
  Entry,
  Result,
  Template,
  Visibility,
} from "../../../entities/list/model/types.ts";
import {
  createResultMessage,
  ownerActionMessage,
  type ErrorLike,
} from "./errorMessage.ts";
import { tr } from "../../../shared/i18n/index.ts";

/** Тело PUT /list-results/:id; совместимо с `ResultInput` из API (файл тестируется без `@/`). */
type ResultInput = {
  revision: number;
  title: string;
  description: string;
  entries: Entry[];
};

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
    super(
      field === "title"
        ? tr("Введите название", "Enter a title")
        : tr("Разложите хотя бы один элемент", "Place at least one item"),
    );
    this.field = field;
  }
}

/** Черновик создан, но до публикации не дошли: повтор создал бы дубль. */
export class DraftLeftBehind extends Error {
  readonly resultId: string;
  /** save — черновик пустой, расстановка не сохранилась; publish — сохранена, не опубликована. */
  readonly stage: "save" | "publish";
  readonly cause: unknown;

  constructor(resultId: string, stage: "save" | "publish", cause?: unknown) {
    super(
      stage === "save"
        ? tr(
            "Топ создан, но расстановку сохранить не удалось",
            "The top was created, but the arrangement could not be saved",
          )
        : tr("Топ сохранён как черновик", "The top was saved as a draft"),
    );
    this.resultId = resultId;
    this.stage = stage;
    this.cause = cause;
  }
}

function isErrorLike(value: unknown): value is ErrorLike {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.status === "number" &&
    typeof v.code === "string" &&
    typeof v.message === "string"
  );
}

/** Текст ошибки публикации для пользователя, с причиной от сервера, если она есть. */
export function publishErrorText(error: unknown): string {
  if (error instanceof NotReady) return error.message;
  if (error instanceof DraftLeftBehind) {
    return isErrorLike(error.cause)
      ? `${error.message}. ${ownerActionMessage(error.cause, "publish")}`
      : error.message;
  }
  if (isErrorLike(error)) return createResultMessage(error);
  return tr("Не удалось опубликовать топ", "Could not publish the top");
}

/** Свой топ по шаблону одним шагом: создать → сохранить расстановку → опубликовать. */
export async function publishArrangement(
  deps: ArrangementDeps,
  input: PublishArrangementInput,
): Promise<Result> {
  const title = input.title.trim();
  const issue = resultPublishIssues(
    title,
    entriesFromLayout(input.layout, input.template.tiers),
  )[0];
  if (issue) throw new NotReady(issue.field === "title" ? "title" : "entries");

  const created = await deps.createResult(input.template.id);
  let saved: Result;
  try {
    if (created.revision === undefined) throw new Error("NO_REVISION");
    saved = await deps.saveResult(created.id, {
      revision: created.revision,
      title,
      description: created.description,
      entries: entriesFromLayout(carryLayout(input.layout, created), created.tiers),
    });
  } catch (cause) {
    throw new DraftLeftBehind(created.id, "save", cause);
  }
  try {
    if (saved.revision === undefined) throw new Error("NO_REVISION");
    return await deps.publishResult(created.id, saved.revision, input.visibility);
  } catch (cause) {
    throw new DraftLeftBehind(created.id, "publish", cause);
  }
}
