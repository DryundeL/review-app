import assert from "node:assert/strict";
import test from "node:test";
import {
  cosmetics,
  noCosmetics,
  pickCosmetics,
  unsafeCosmetics,
} from "../../../shared/lib/cosmeticFixtures.ts";
import { parseFollowStateText } from "./parseProfile.ts";

test("follow status validates all three states", () => {
  for (const followStatus of ["none", "pending", "following"]) {
    const value = { followStatus, isFollowing: followStatus === "following" };
    assert.deepEqual(parseFollowStateText(JSON.stringify(value)), value);
  }
});

test("follow status rejects inconsistent or unknown states", () => {
  for (const value of [
    { followStatus: "pending", isFollowing: true },
    { followStatus: "following", isFollowing: false },
    { followStatus: "unknown", isFollowing: false },
    { followStatus: "pending", isFollowing: "false" },
  ])
    assert.throws(() => parseFollowStateText(JSON.stringify(value)));
  assert.throws(() => parseFollowStateText("{"));
});

test("public profile preserves privacy and never exposes another user's Telegram ID", async () => {
  const { parsePublicProfileText } = await import("./parseProfile.ts");
  const payload = {
    id: "11111111-1111-4111-8111-111111111111",
    username: "reviewer",
    firstName: "Имя",
    lastName: "",
    followersCount: 1,
    followingCount: 0,
    isFollowing: true,
    isMe: false,
    isProfilePrivate: true,
    followStatus: "following",
    telegramId: 12345,
  };
  const profile = parsePublicProfileText(JSON.stringify(payload));
  assert.equal(profile.isProfilePrivate, true);
  assert.equal(profile.followStatus, "following");
  assert.equal(profile.telegramId, undefined);
  assert.equal(
    parsePublicProfileText(JSON.stringify({ ...payload, isMe: true })).telegramId,
    "12345",
  );
});

test("profile accepts direct cosmetic URLs and rejects unsafe paths", async () => {
  const { parsePublicProfileText } = await import("./parseProfile.ts");
  const payload = {
    id: "11111111-1111-4111-8111-111111111111",
    username: "ann",
    firstName: "Ann",
    lastName: "",
    followersCount: 0,
    followingCount: 0,
    isFollowing: false,
    isMe: false,
    background: "/storage/gemification/custom-bg.webp",
    avatarFrame: "//evil.test/a.webp",
    backdrop: "/storage/../secret.webp",
  };
  const result = parsePublicProfileText(JSON.stringify(payload));
  assert.equal(result.background, payload.background);
  assert.equal(result.avatarFrame, undefined);
  assert.equal(result.backdrop, undefined);
});

test("follow lists keep storage cosmetics and drop foreign ones", async () => {
  const { parseFollowConnectionListText } = await import("./parseProfile.ts");
  const connection = (extra: object) =>
    parseFollowConnectionListText(
      JSON.stringify({
        items: [
          {
            userId: "11111111-1111-4111-8111-111111111111",
            username: "ann",
            isFollowing: false,
            createdAt: "2026-12-29T10:00:00Z",
            ...extra,
          },
        ],
      }),
    ).items[0];
  assert.deepEqual(pickCosmetics(connection(cosmetics)), cosmetics);
  assert.deepEqual(pickCosmetics(connection(unsafeCosmetics)), noCosmetics);
});

test("profile keeps its badge and drops a foreign one", async () => {
  const { parsePublicProfileText } = await import("./parseProfile.ts");
  const badge = (value: string) =>
    parsePublicProfileText(
      JSON.stringify({
        id: "11111111-1111-4111-8111-111111111111",
        username: "ann",
        firstName: "Ann",
        lastName: "",
        followersCount: 0,
        followingCount: 0,
        isFollowing: false,
        isMe: false,
        badge: value,
      }),
    ).badge;
  assert.equal(badge(cosmetics.badge), cosmetics.badge);
  assert.equal(badge(unsafeCosmetics.badge), undefined);
});

test("an uploaded avatar is kept in a profile and in a list of followers", async () => {
  const { parsePublicProfileText, parseFollowConnectionListText } =
    await import("./parseProfile.ts");
  const photoUrl = "/storage/images/11111111-1111-4111-8111-111111111111.webp";
  const id = "11111111-1111-4111-8111-111111111111";
  const profile = {
    id,
    username: "ann",
    firstName: "Ann",
    lastName: "",
    followersCount: 0,
    followingCount: 0,
    isFollowing: false,
    isMe: false,
  };
  assert.equal(
    parsePublicProfileText(JSON.stringify({ ...profile, photoUrl })).photoUrl,
    photoUrl,
  );
  assert.equal(
    parsePublicProfileText(JSON.stringify({ ...profile, photoUrl: "http://a/b.jpg" }))
      .photoUrl,
    undefined,
  );
  const follower = { userId: id, username: "ann", isFollowing: false, createdAt: "x" };
  assert.equal(
    parseFollowConnectionListText(JSON.stringify({ items: [{ ...follower, photoUrl }] }))
      .items[0]?.photoUrl,
    photoUrl,
  );
});
