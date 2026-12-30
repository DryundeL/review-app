import assert from "node:assert/strict";
import { test } from "node:test";
import { compressAttempts, compressImage } from "./compressImage.ts";

const sides = (width: number, height: number) => [
  ...new Set(compressAttempts(width, height).map((a) => `${a.width}x${a.height}`)),
];

test("a phone photo is scaled down step by step, keeping its proportions", () => {
  assert.deepEqual(sides(4032, 3024), ["1024x768", "683x512", "455x341", "320x240"]);
  assert.deepEqual(sides(3024, 4032)[0], "768x1024");
});

test("quality drops before the size does", () => {
  const attempts = compressAttempts(2000, 1000);
  assert.deepEqual(
    attempts.slice(0, 5).map((a) => [a.width, a.quality]),
    [
      [1024, 0.85],
      [1024, 0.75],
      [1024, 0.65],
      [1024, 0.5],
      [683, 0.85],
    ],
  );
});

test("small images are never enlarged and thin ones keep at least one pixel", () => {
  assert.deepEqual(sides(200, 100), ["200x100"]);
  assert.equal(sides(20_000, 5)[0], "1024x1");
});

test("a file within the limit is returned as is", async () => {
  const file = new File(["x"], "a.png", { type: "image/png" });
  assert.equal(await compressImage(file, 10), file);
});

test("a JPEG is always redrawn: its rotation is lost on the server", async (t) => {
  let opened = 0;
  Object.assign(globalThis, {
    createImageBitmap: async () => {
      opened++;
      throw new Error("no canvas in Node");
    },
  });
  t.after(() => Reflect.deleteProperty(globalThis, "createImageBitmap"));
  const png = new File(["x"], "a.png", { type: "image/png" });
  await assert.rejects(
    compressImage(new File(["x"], "a.jpg", { type: "image/jpeg" }), 10),
  );
  await assert.rejects(compressImage(png, 10, true));
  assert.equal(opened, 2);
});

test("a file that cannot be opened gives a readable error", async () => {
  const file = new File(["not an image"], "a.txt", { type: "text/plain" });
  await assert.rejects(
    compressImage(file, 100),
    /Не удалось сжать фото, выберите другое/,
  );
});
