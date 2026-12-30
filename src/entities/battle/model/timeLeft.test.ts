import assert from "node:assert/strict";
import { test } from "node:test";
import { timeLeftText } from "./timeLeft.ts";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const left = (ms: number) => timeLeftText(new Date(ms).toISOString(), 0);

test("the time left is in hours up to a day, then in days", () => {
  assert.equal(left(-MINUTE), "До конца меньше часа");
  assert.equal(left(30 * MINUTE), "До конца меньше часа");
  assert.equal(left(HOUR), "До конца меньше часа");
  assert.equal(left(HOUR + MINUTE), "До конца: 2 часа");
  assert.equal(left(5 * HOUR), "До конца: 5 часов");
  assert.equal(left(24 * HOUR), "До конца: 24 часа");
  assert.equal(left(25 * HOUR), "До конца: 1 день");
  assert.equal(left(72 * HOUR - MINUTE), "До конца: 3 дня");
  assert.equal(left(7 * 24 * HOUR), "До конца: 7 дней");
});
