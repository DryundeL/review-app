import assert from "node:assert/strict";
import { test } from "node:test";
import { battleLeaders, battlePercents } from "./results.ts";

const percents = (...votes: (number | undefined)[]) =>
  battlePercents(votes.map((votesCount) => ({ votesCount })));

test("results stay hidden until every option has a count", () => {
  assert.equal(percents(undefined, undefined), null);
  assert.equal(percents(3, undefined), null);
});

test("no votes means 0% for everyone", () => {
  assert.deepEqual(percents(0, 0), [0, 0]);
});

test("percents always add up to 100", () => {
  assert.deepEqual(percents(2, 1), [67, 33]);
  assert.deepEqual(percents(1, 1, 1), [34, 33, 33]);
  assert.deepEqual(percents(5, 0), [100, 0]);
  for (const votes of [
    [1, 2, 3, 1],
    [999, 1, 1, 1],
    [7, 11, 13],
  ]) {
    const sum = percents(...votes)!.reduce((a, b) => a + b, 0);
    assert.equal(sum, 100, votes.join("/"));
  }
});

test("leaders are all the options with the most votes", () => {
  const leaders = (...votes: (number | undefined)[]) =>
    battleLeaders(votes.map((votesCount, i) => ({ id: String(i), votesCount })));
  assert.deepEqual(leaders(3, 1), ["0"]);
  assert.deepEqual(leaders(2, 1, 2), ["0", "2"]);
  assert.deepEqual(leaders(0, 0), []);
  assert.deepEqual(leaders(undefined, undefined), []);
  assert.deepEqual(leaders(3, undefined), []);
});
