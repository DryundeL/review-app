import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { localeFromAcceptLanguage, localeFromLanguageCode } from "./locale.ts";
import { plural, setLocaleProvider, tr } from "./index.ts";

describe("localeFromAcceptLanguage", () => {
  it("берёт первую поддерживаемую локаль по q", () => {
    assert.equal(localeFromAcceptLanguage("en-US,en;q=0.9,ru;q=0.8"), "en");
    assert.equal(localeFromAcceptLanguage("ru-RU,ru;q=0.9,en;q=0.8"), "ru");
    assert.equal(localeFromAcceptLanguage("de-DE,de;q=0.9,en;q=0.5,ru;q=0.4"), "en");
    assert.equal(localeFromAcceptLanguage("uk;q=1,ru;q=0.8,en;q=0.9"), "en");
    assert.equal(localeFromAcceptLanguage("en;q=0,ru"), "ru");
  });

  it("без подходящего языка — русский по умолчанию", () => {
    assert.equal(localeFromAcceptLanguage(undefined), "ru");
    assert.equal(localeFromAcceptLanguage(""), "ru");
    assert.equal(localeFromAcceptLanguage("de,fr"), "ru");
    assert.equal(localeFromAcceptLanguage("*"), "ru");
    assert.equal(localeFromAcceptLanguage("x".repeat(600)), "ru");
  });
});

describe("localeFromLanguageCode", () => {
  it("сопоставляет код Telegram", () => {
    assert.equal(localeFromLanguageCode("ru"), "ru");
    assert.equal(localeFromLanguageCode("ru-RU"), "ru");
    assert.equal(localeFromLanguageCode("uk"), "en");
    assert.equal(localeFromLanguageCode("en"), "en");
    assert.equal(localeFromLanguageCode("pt-br"), "en");
    assert.equal(localeFromLanguageCode(""), null);
    assert.equal(localeFromLanguageCode(42), null);
    assert.equal(localeFromLanguageCode("<script>"), null);
  });
});

describe("tr / plural", () => {
  it("переключаются провайдером локали", () => {
    setLocaleProvider(() => "en");
    assert.equal(tr("Обзор", "Review"), "Review");
    assert.equal(
      plural(1, ["обзор", "обзора", "обзоров"], ["review", "reviews"]),
      "review",
    );
    assert.equal(
      plural(5, ["обзор", "обзора", "обзоров"], ["review", "reviews"]),
      "reviews",
    );
    setLocaleProvider(() => "ru");
    assert.equal(tr("Обзор", "Review"), "Обзор");
    assert.equal(
      plural(3, ["обзор", "обзора", "обзоров"], ["review", "reviews"]),
      "обзора",
    );
  });
});
