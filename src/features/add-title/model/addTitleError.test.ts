import assert from "node:assert/strict";
import { test } from "node:test";
import { setLocaleProvider } from "../../../shared/i18n/index.ts";
import { addTitleErrorText, needsUltimate } from "./addTitleError.ts";

const refusal = (reason: string) => ({
  status: 422,
  code: "VALIDATION_ERROR",
  message: "invalid input",
  details: { field: "url", reason },
});
const REASONS = [
  "ultimate_required",
  "unsupported_site",
  "not_a_title",
  "not_found",
  "unsupported_kind",
  "use_shikimori",
  "adult",
];
const answers = () => [
  ...REASONS.map((reason) => addTitleErrorText(refusal(reason))),
  addTitleErrorText({ status: 429, code: "RATE_LIMITED", message: "" }),
  addTitleErrorText({ status: 429, code: "TITLES_LIMIT", message: "" }),
  addTitleErrorText({ status: 503, code: "SOURCE_UNAVAILABLE", message: "" }),
  addTitleErrorText(refusal("something_new")),
];

test("each refusal has its own text in both languages", () => {
  const ru = answers();
  setLocaleProvider(() => "en");
  const en = answers();
  setLocaleProvider(() => "ru");
  assert.equal(new Set([...ru, ...en]).size, ru.length * 2);
  // Wikipedia is among the sites, but a game is read only from Steam.
  assert.match(ru[4]!, /для игры нужна ссылка из Steam/);
  assert.equal(ru[8], "Сегодня уже добавлено 10. Следующее можно добавить позже.");
  assert.equal(ru[9], "Источник не отвечает. Попробуйте позже.");
});

test("an unknown refusal gives the general text, a lost connection its own", () => {
  const general = addTitleErrorText(refusal("something_new"));
  assert.equal(addTitleErrorText(refusal("__proto__")), general);
  assert.equal(addTitleErrorText(new Error("x is not a function")), general);
  assert.equal(
    addTitleErrorText({ status: 0, code: "UNKNOWN", message: "Нет связи" }),
    "Нет связи",
  );
});

test("only the missing subscription leads to Ultimate", () => {
  assert.equal(needsUltimate(refusal("ultimate_required")), true);
  assert.equal(needsUltimate(refusal("adult")), false);
  assert.equal(needsUltimate(new Error("x")), false);
});
