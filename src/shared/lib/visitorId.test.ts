import assert from "node:assert/strict";
import { test } from "node:test";
import { isVisitorId, readOrCreateVisitorId } from "./visitorId.ts";

const ID_A = "3f2b8c1e-9d4a-4e7b-8a1c-0b5d6e7f8a9b";
const ID_B = "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d";

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

test("isVisitorId принимает только UUID", () => {
  assert.equal(isVisitorId(ID_A), true);
  for (const bad of [null, "", "abc", `${ID_A}x`, ID_A.replaceAll("-", ""), 42]) {
    assert.equal(isVisitorId(bad), false);
  }
});

test("readOrCreateVisitorId переиспользует сохранённый id", () => {
  const storage = memoryStorage({ "rh-visitor-id": ID_A });
  let calls = 0;
  const id = readOrCreateVisitorId(storage, () => {
    calls += 1;
    return ID_B;
  });
  assert.equal(id, ID_A);
  assert.equal(calls, 0);
});

test("readOrCreateVisitorId создаёт и сохраняет id, заменяя мусор", () => {
  const storage = memoryStorage({ "rh-visitor-id": "not-a-uuid" });
  assert.equal(readOrCreateVisitorId(storage, () => ID_B), ID_B);
  assert.equal(storage.data.get("rh-visitor-id"), ID_B);
});

test("readOrCreateVisitorId работает без хранилища и при его ошибках", () => {
  assert.equal(readOrCreateVisitorId(null, () => ID_B), ID_B);
  const broken = {
    getItem: () => {
      throw new Error("denied");
    },
    setItem: () => {
      throw new Error("denied");
    },
  };
  assert.equal(readOrCreateVisitorId(broken, () => ID_B), ID_B);
});

test("readOrCreateVisitorId возвращает null, если генератор недоступен", () => {
  assert.equal(
    readOrCreateVisitorId(null, () => {
      throw new Error("no crypto");
    }),
    null,
  );
  assert.equal(readOrCreateVisitorId(null, () => "bad"), null);
});
