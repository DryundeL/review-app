import assert from "node:assert/strict";
import { test } from "node:test";
import { loginPath, safeReturnPath } from "./returnPath.ts";

test("safeReturnPath пропускает внутренние пути приложения", () => {
  assert.equal(safeReturnPath("/my-lists?create=template"), "/my-lists?create=template");
  assert.equal(
    safeReturnPath("/list-results/e0000000-0000-4000-8000-000000000001"),
    "/list-results/e0000000-0000-4000-8000-000000000001",
  );
});

test("safeReturnPath отклоняет внешние и опасные адреса", () => {
  for (const raw of [
    null,
    "",
    "https://evil.example",
    "//evil.example/x",
    "/\\evil.example",
    "javascript:alert(1)",
    "my-lists",
    "/profile?next=/x",
    "/a b",
    `/${"a".repeat(300)}`,
  ]) {
    assert.equal(safeReturnPath(raw), null, String(raw));
  }
});

test("loginPath кодирует путь возврата", () => {
  assert.equal(
    loginPath("/my-lists?create=template"),
    "/profile?next=%2Fmy-lists%3Fcreate%3Dtemplate",
  );
  assert.equal(loginPath("//evil.example"), "/profile");
});
