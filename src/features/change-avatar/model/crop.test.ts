import assert from "node:assert/strict";
import { test } from "node:test";
import { cropSquare, moveCrop } from "./crop.ts";

const wide = { width: 1000, height: 500 };
const view = (zoom: number, x = 0.5, y = 0.5) => ({ zoom, x, y });

test("the square is centred and never leaves the photo", () => {
  assert.deepEqual(cropSquare(wide, view(1)), { sx: 250, sy: 0, side: 500 });
  assert.equal(cropSquare(wide, view(1, 0, 0)).sx, 0);
  assert.equal(cropSquare(wide, view(1, 1, 1)).sx, 500);
  assert.deepEqual(cropSquare(wide, view(2)), { sx: 375, sy: 125, side: 250 });
  assert.deepEqual(cropSquare({ width: 500, height: 1000 }, view(1, 0.5, 1)), {
    sx: 0,
    sy: 500,
    side: 500,
  });
});

test("zoom is limited and the smallest photo keeps one pixel", () => {
  assert.equal(cropSquare(wide, view(9)).side, 125);
  assert.equal(cropSquare(wide, view(0)).side, 500);
  assert.deepEqual(cropSquare({ width: 1, height: 1 }, view(4)), {
    sx: 0,
    sy: 0,
    side: 1,
  });
});

test("moving goes by shares of the frame and stops at the edge without a dead zone", () => {
  const moved = moveCrop(wide, view(1), 0.1, 0);
  assert.equal(cropSquare(wide, moved).sx, 300);
  const edge = moveCrop(wide, view(1), 100, 100);
  assert.equal(cropSquare(wide, edge).sx, 500);
  assert.equal(cropSquare(wide, moveCrop(wide, edge, -0.1, 0)).sx, 450);
});
