import assert from "node:assert/strict";
import test from "node:test";
import type { InboxNotification } from "../../../entities/settings/model/types.ts";
import { setLocaleProvider } from "../../../shared/i18n/index.ts";
import { formatNotificationTime, groupByDay } from "./dates.ts";
import { markPagesRead, nextInboxOffset, uniqueInboxItems } from "./inboxPages.ts";
import { notificationHref, phraseParts } from "./notification.ts";
import { groupPreferences } from "./preferenceGroups.ts";

const note = (extra: Partial<InboxNotification> = {}): InboxNotification => ({
  id: "n1",
  type: "like",
  title: "t",
  body: "b",
  count: 1,
  actors: [],
  subject: null,
  excerpt: null,
  actorId: null,
  reviewId: null,
  commentId: null,
  parentCommentId: null,
  resultId: null,
  battleId: null,
  isRead: false,
  createdAt: "2026-12-27T14:00:00Z",
  ...extra,
});

test("every type leads to its page, an unknown one nowhere", () => {
  const ids = { actorId: "a", reviewId: "r", resultId: "l", battleId: "b" };
  const cases: Array<[Partial<InboxNotification>, string | null]> = [
    [{ type: "like" }, "/reviews/r"],
    [{ type: "list_like" }, "/list-results/l"],
    [{ type: "battle_vote", count: 12 }, "/battles/b"],
    [{ type: "comment", commentId: "c" }, "/reviews/r?commentId=c"],
    [
      { type: "comment_reply", commentId: "c", parentCommentId: "p" },
      "/reviews/r?commentId=c&parentCommentId=p",
    ],
    [{ type: "follow" }, "/profiles/a"],
    [{ type: "follow", count: 2 }, "/profile"],
    [{ type: "follow_request" }, "/profile?tab=requests"],
    [{ type: "follow_approved" }, "/profiles/a"],
    [{ type: "achievement", count: 2 }, "/achievements"],
    [{ type: "new_type" }, null],
  ];
  for (const [extra, href] of cases)
    assert.equal(notificationHref(note({ ...ids, ...extra })), href, extra.type);
  assert.equal(notificationHref(note({ type: "battle_vote" })), null);
});

const strong = (body: string, name: string | null, subject: string | null) => {
  const parts = phraseParts({
    body,
    subject,
    actors: name === null ? [] : [{ id: "a", name }],
  });
  assert.equal(parts.map((part) => part.text).join(""), body);
  return parts.filter((part) => part.strong).map((part) => part.text);
};

test("phrase highlights the name and the quoted subject", () => {
  assert.deepEqual(strong("@ann ставит лайк обзору «Дюна»", "@ann", "Дюна"), [
    "@ann",
    "Дюна",
  ]);
  assert.deepEqual(strong("@ann liked your review “Dune”", "@ann", "Dune"), [
    "@ann",
    "Dune",
  ]);
  assert.deepEqual(
    strong("В битве «Кто «сильнее»?» уже 2 голоса", null, "Кто «сильнее»?"),
    ["Кто «сильнее»?"],
  );
  for (const body of [
    "Получено достижение «Movie critic» и ещё 1",
    "Achievement unlocked: “Movie critic”",
  ])
    assert.deepEqual(strong(body, null, "Movie critic"), ["Movie critic"]);
  assert.deepEqual(strong("Получено новое достижение", null, null), []);
  // Имя совпадает с названием.
  assert.deepEqual(strong("Дюна ставит лайк обзору «Дюна»", "Дюна", "Дюна"), [
    "Дюна",
    "Дюна",
  ]);
  assert.deepEqual(strong("«Дюна» комментирует обзор «Дюна»", "«Дюна»", "Дюна"), [
    "«Дюна»",
    "Дюна",
  ]);
  // Ничего не нашли — без выделения.
  assert.deepEqual(strong("Кто-то отвечает", "@ann", "Дюна"), []);
  assert.deepEqual(strong("«Дюна» отвечает на ваш комментарий", "«Дюна»", "Дюна"), [
    "«Дюна»",
  ]);
});

test("time gets coarser with age", () => {
  const now = new Date(2026, 11, 27, 15, 0);
  const format = (...args: [number, number, number, number, number]) =>
    formatNotificationTime(new Date(...args), now).replace(/[\u00a0\u202f]/g, " ");
  assert.equal(format(2026, 11, 27, 15, 1), "только что");
  assert.equal(format(2026, 11, 27, 14, 55), "5 мин");
  assert.equal(format(2026, 11, 27, 11, 30), "3 ч");
  assert.equal(format(2026, 11, 26, 18, 40), "вчера, 18:40");
  assert.equal(format(2026, 11, 3, 9, 0), "3 дек");
  assert.equal(format(2025, 11, 3, 9, 0), "3 дек. 2025");
  assert.equal(formatNotificationTime(new Date("bad"), now), "");
  setLocaleProvider(() => "en");
  try {
    assert.equal(format(2026, 11, 27, 14, 55), "5 min");
    assert.equal(format(2026, 11, 26, 18, 40), "yesterday, 6:40 PM");
    assert.equal(format(2025, 11, 3, 9, 0), "Dec 3, 2025");
  } finally {
    setLocaleProvider(() => "ru");
  }
});

test("days split at local midnight and empty groups are dropped", () => {
  const now = new Date(2026, 11, 27, 0, 10);
  const at = (...args: [number, number, number, number, number]) => ({
    createdAt: new Date(...args).toISOString(),
  });
  const today = at(2026, 11, 27, 0, 0);
  const yesterday = at(2026, 11, 26, 23, 59);
  const earlier = at(2026, 11, 25, 23, 59);
  assert.deepEqual(groupByDay([today, yesterday, earlier], now), [
    { day: "today", items: [today] },
    { day: "yesterday", items: [yesterday] },
    { day: "earlier", items: [earlier] },
  ]);
  assert.deepEqual(
    groupByDay([earlier], now).map((group) => group.day),
    ["earlier"],
  );
});

test("pages: offset, repeats and reading", () => {
  const full = {
    items: Array.from({ length: 20 }, (_, index) => note({ id: `n${index}` })),
  };
  const tail = { items: [note({ id: "n19", body: "повтор" }), note({ id: "n20" })] };
  assert.equal(nextInboxOffset(full, [full, full]), 40);
  assert.equal(nextInboxOffset(tail, [full, tail]), undefined);

  const data = { pages: [full, tail], pageParams: [0, 20] };
  const items = uniqueInboxItems(data);
  assert.equal(items.length, 21);
  assert.equal(items[19]?.body, "b");

  const unread = (id?: string) =>
    uniqueInboxItems(markPagesRead(data, id)).filter((item) => !item.isRead).length;
  assert.equal(unread("n20"), 20);
  assert.equal(unread(), 0);
  assert.equal(uniqueInboxItems(data)[0]?.isRead, false);
});

test("preferences are grouped in the front-end order, unknown ones last", () => {
  const item = (name: string) => ({ name, title: name, text: name, enabled: true });
  const groups = groupPreferences(
    ["new_type", "achievement", "follow", "comment", "battle_vote", "like"].map(item),
  );
  assert.deepEqual(
    groups.map((group) => [group.key, group.items.map(({ name }) => name)]),
    [
      ["reviews", ["like", "comment"]],
      ["tops", ["battle_vote"]],
      ["follows", ["follow"]],
      ["achievements", ["achievement"]],
      ["other", ["new_type"]],
    ],
  );
});
