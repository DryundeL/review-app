import assert from "node:assert/strict";
import test from "node:test";
import { applyOperations, createEntryQueue, type EntryOperation } from "./entryQueue.ts";

function setup() {
  const sent: EntryOperation[] = [];
  const pending: { resolve: () => void; reject: (error: Error) => void }[] = [];
  const queue = createEntryQueue((operation) => {
    sent.push(operation);
    return new Promise<void>((resolve, reject) => pending.push({ resolve, reject }));
  });
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  const progress = (value: number) =>
    queue.push({ kind: "change", change: { progress: value } });
  return { sent, pending, queue, settle, progress };
}

test("нажатия во время запроса сливаются в один с последним значением", async () => {
  const { sent, pending, queue, settle, progress } = setup();
  progress(1);
  progress(2);
  queue.push({ kind: "change", change: { rating: 9 } });
  progress(3);
  assert.equal(sent.length, 1);
  const view = applyOperations(null, queue.getState().operations);
  assert.equal(view?.progress, 3);
  assert.equal(view?.rating, 9);

  pending[0]!.resolve();
  await settle();
  assert.deepEqual(sent[1], { kind: "change", change: { progress: 3, rating: 9 } });
  pending[1]!.resolve();
  await settle();
  assert.equal(sent.length, 2);
  assert.deepEqual(queue.getState(), { operations: [], error: null });
});

test("ошибка сбрасывает очередь, следующее нажатие отправляется заново", async () => {
  const { sent, pending, queue, settle, progress } = setup();
  progress(1);
  progress(2);
  const failure = new Error("offline");
  pending[0]!.reject(failure);
  await settle();
  assert.equal(sent.length, 1);
  assert.deepEqual(queue.getState(), { operations: [], error: failure });
  assert.equal(applyOperations(null, queue.getState().operations), null);

  progress(1);
  assert.equal(queue.getState().error, null);
  assert.equal(sent.length, 2);
});

test("удаление отменяет неотправленное, а правка после него создаёт запись заново", async () => {
  const { sent, pending, queue, settle, progress } = setup();
  progress(1);
  progress(2);
  queue.push({ kind: "remove" });
  assert.equal(applyOperations(null, queue.getState().operations), null);
  queue.push({ kind: "change", change: { status: "planned" } });
  assert.equal(applyOperations(null, queue.getState().operations)?.status, "planned");
  for (let index = 0; index < 3; index += 1) {
    pending[index]!.resolve();
    await settle();
  }
  assert.deepEqual(sent, [
    { kind: "change", change: { progress: 1 } },
    { kind: "remove" },
    { kind: "change", change: { status: "planned" } },
  ]);
});
