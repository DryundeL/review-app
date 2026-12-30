import assert from "node:assert/strict";
import test, { mock } from "node:test";
import { hideUltimateCard, isUltimateCardHidden } from "./cardDismissal.ts";

const DAY = 86_400_000;

test("a closed card stays hidden for 30 days", () => {
  const values = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    },
  });
  mock.timers.enable({ apis: ["Date"], now: 1_000 * DAY });
  try {
    assert.equal(isUltimateCardHidden(), false);
    hideUltimateCard();
    assert.equal(isUltimateCardHidden(), true);
    mock.timers.setTime(1_029 * DAY);
    assert.equal(isUltimateCardHidden(), true);
    mock.timers.setTime(1_030 * DAY);
    assert.equal(isUltimateCardHidden(), false);
    mock.timers.setTime(900 * DAY);
    assert.equal(isUltimateCardHidden(), false);
  } finally {
    mock.timers.reset();
  }
});

test("the card is shown when the storage is unavailable", () => {
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    get() {
      throw new Error("denied");
    },
  });
  hideUltimateCard();
  assert.equal(isUltimateCardHidden(), false);
});
