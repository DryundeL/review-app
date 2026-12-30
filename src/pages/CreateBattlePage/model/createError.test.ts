import assert from "node:assert/strict";
import { test } from "node:test";
import { createError } from "./createError.ts";

const invalid = (field: string, reason: string, index?: number) =>
  createError({
    status: 422,
    code: "VALIDATION_ERROR",
    message: "invalid input",
    details: { field, reason, index },
  });

test("option errors point at the option by index", () => {
  assert.deepEqual(invalid("options.imageId", "too_large", 1), {
    option: 1,
    text: "Фото больше 100 КБ, выберите другое",
  });
  assert.deepEqual(invalid("options.title", "too_long", 0), {
    option: 0,
    text: "Не больше 150 символов",
  });
  assert.equal(invalid("options.mediaObjectType", "__proto__", 2).option, 2);
});

test("question errors are shown at the question", () => {
  assert.deepEqual(invalid("question", "required"), {
    question: true,
    text: "Обязательное поле",
  });
});

test("the daily quota has its own text, other limits keep the common one", () => {
  const limited = (code: string) =>
    createError({ status: 429, code, message: "Слишком много запросов" }).text;
  assert.equal(limited("QUOTA_EXCEEDED"), "Не больше 20 битв в сутки");
  assert.equal(limited("RATE_LIMITED"), "Слишком много запросов");
});

test("technical server messages are not shown", () => {
  assert.doesNotMatch(invalid("options", "too_few").text, /invalid input/);
});

test("a refusal without the subscription says what needs it", () => {
  assert.deepEqual(invalid("options", "ultimate_required"), {
    text: "Больше 4 вариантов — с review-hub ultimate",
  });
  assert.deepEqual(invalid("durationDays", "ultimate_required"), {
    text: "Срок битвы — с review-hub ultimate",
  });
});
