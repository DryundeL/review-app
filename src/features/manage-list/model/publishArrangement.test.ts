import assert from "node:assert/strict";
import { test } from "node:test";
import type { Layout } from "../../../entities/list/model/layout.ts";
import type { Result, Tier } from "../../../entities/list/model/types.ts";
import {
  DraftLeftBehind,
  NotReady,
  publishArrangement,
  publishErrorText,
  type ArrangementDeps,
} from "./publishArrangement.ts";

const tier: Tier = { id: "tier-s", name: "S", color: "#ff7f7f" };
const template = { id: "T", tiers: [tier] };

function result(
  revision: number | undefined,
  status: "draft" | "published" = "draft",
): Result {
  return {
    id: "R",
    typeCode: "anime",
    format: "tiers",
    title: "Шаблон",
    description: "из шаблона",
    author: { id: "u", username: "u" },
    template: { id: "T", title: "Шаблон", hasRating: false },
    canCreateOwn: true,
    tiers: [tier],
    items: [{ id: "i1", title: "Один" }],
    entries: [],
    likesCount: 0,
    dislikesCount: 0,
    viewsCount: 0,
    revision,
    status,
  };
}

const placed: Layout = { groups: new Map([["tier-s", ["i1"]]]), unplaced: [] };
const empty: Layout = { groups: new Map([["tier-s", []]]), unplaced: ["i1"] };

function fakeDeps(overrides: Partial<ArrangementDeps> = {}) {
  const calls: string[] = [];
  const saved: unknown[] = [];
  const deps: ArrangementDeps = {
    createResult: async (templateId) => {
      calls.push(`create:${templateId}`);
      return result(1);
    },
    saveResult: async (id, input) => {
      calls.push(`save:${id}`);
      saved.push(input);
      return result(2);
    },
    publishResult: async (id, revision, visibility) => {
      calls.push(`publish:${id}:${revision}:${visibility}`);
      return result(3, "published");
    },
    ...overrides,
  };
  return { deps, calls, saved };
}

test("публикует: create → save с entries и title → publish с revision из save", async () => {
  const { deps, calls, saved } = fakeDeps();
  const published = await publishArrangement(deps, {
    template,
    layout: placed,
    title: "  Мой топ ",
    visibility: "unlisted",
  });
  assert.deepEqual(calls, ["create:T", "save:R", "publish:R:2:unlisted"]);
  assert.deepEqual(saved[0], {
    revision: 1,
    title: "Мой топ",
    description: "из шаблона",
    entries: [{ itemId: "i1", tierId: "tier-s", position: 1 }],
  });
  assert.equal(published.status, "published");
});

test("пустое название → NotReady('title'), запросов нет", async () => {
  const { deps, calls } = fakeDeps();
  await assert.rejects(
    publishArrangement(deps, {
      template,
      layout: placed,
      title: "   ",
      visibility: "public",
    }),
    (error: unknown) => error instanceof NotReady && error.field === "title",
  );
  assert.deepEqual(calls, []);
});

test("пустая раскладка → NotReady('entries'), запросов нет", async () => {
  const { deps, calls } = fakeDeps();
  await assert.rejects(
    publishArrangement(deps, {
      template,
      layout: empty,
      title: "Топ",
      visibility: "public",
    }),
    (error: unknown) => error instanceof NotReady && error.field === "entries",
  );
  assert.deepEqual(calls, []);
});

test("createResult упал → исходная ошибка, не DraftLeftBehind", async () => {
  const boom = new Error("quota");
  const { deps } = fakeDeps({
    createResult: async () => {
      throw boom;
    },
  });
  await assert.rejects(
    publishArrangement(deps, {
      template,
      layout: placed,
      title: "Топ",
      visibility: "public",
    }),
    (error: unknown) => error === boom,
  );
});

test("saveResult упал → DraftLeftBehind с resultId созданного", async () => {
  const { deps, calls } = fakeDeps({
    saveResult: async () => {
      throw new Error("stale entries");
    },
  });
  await assert.rejects(
    publishArrangement(deps, {
      template,
      layout: placed,
      title: "Топ",
      visibility: "public",
    }),
    (error: unknown) => error instanceof DraftLeftBehind && error.resultId === "R",
  );
  assert.deepEqual(calls, ["create:T"]);
});

test("publishResult упал → DraftLeftBehind с resultId и исходной причиной", async () => {
  const boom = new Error("hidden");
  const { deps } = fakeDeps({
    publishResult: async () => {
      throw boom;
    },
  });
  await assert.rejects(
    publishArrangement(deps, {
      template,
      layout: placed,
      title: "Топ",
      visibility: "public",
    }),
    (error: unknown) =>
      error instanceof DraftLeftBehind && error.resultId === "R" && error.cause === boom,
  );
});

test("у созданного нет revision → DraftLeftBehind, save не вызывается", async () => {
  const { deps, calls } = fakeDeps({
    createResult: async () => {
      calls.push("create:T");
      return result(undefined);
    },
  });
  await assert.rejects(
    publishArrangement(deps, {
      template,
      layout: placed,
      title: "Топ",
      visibility: "public",
    }),
    (error: unknown) => error instanceof DraftLeftBehind && error.resultId === "R",
  );
  assert.deepEqual(calls, ["create:T"]);
});

test("DraftLeftBehind помнит, на каком шаге упало", async () => {
  const saveFail = fakeDeps({
    saveResult: async () => {
      throw new Error("x");
    },
  });
  await assert.rejects(
    publishArrangement(saveFail.deps, {
      template,
      layout: placed,
      title: "Топ",
      visibility: "public",
    }),
    (error: unknown) => error instanceof DraftLeftBehind && error.stage === "save",
  );
  const publishFail = fakeDeps({
    publishResult: async () => {
      throw new Error("x");
    },
  });
  await assert.rejects(
    publishArrangement(publishFail.deps, {
      template,
      layout: placed,
      title: "Топ",
      visibility: "public",
    }),
    (error: unknown) => error instanceof DraftLeftBehind && error.stage === "publish",
  );
});

test("publishErrorText: расстановка не сохранилась — честно и с причиной", () => {
  const cause = {
    status: 422,
    code: "VALIDATION_ERROR",
    message: "bad",
    details: { field: "title" },
  };
  assert.equal(
    publishErrorText(new DraftLeftBehind("R", "save", cause)),
    "Топ создан, но расстановку сохранить не удалось. Не хватает: названия",
  );
});

test("publishErrorText: не опубликовался — черновик и причина", () => {
  const cause = { status: 403, code: "HIDDEN_BY_MODERATOR", message: "x" };
  assert.equal(
    publishErrorText(new DraftLeftBehind("R", "publish", cause)),
    "Топ сохранён как черновик. Скрыто модератором",
  );
  assert.equal(
    publishErrorText(new DraftLeftBehind("R", "publish", new Error("net"))),
    "Топ сохранён как черновик",
  );
});

test("publishErrorText: NotReady, ошибка создания, неизвестное", () => {
  assert.equal(
    publishErrorText(new NotReady("entries")),
    "Разложите хотя бы один элемент",
  );
  assert.equal(
    publishErrorText({ status: 422, code: "QUOTA_EXCEEDED", message: "x" }),
    "Достигнут лимит: 200 топов",
  );
  assert.equal(publishErrorText(new Error("boom")), "Не удалось опубликовать топ");
});
