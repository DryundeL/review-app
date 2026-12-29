import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  parseEquippedText,
  parseGamificationMeText,
  parseShopCatalogText,
} from "./parseGamification.ts";

describe("parseGamification", () => {
  it("parses catalog and drops bad codes", () => {
    const catalog = parseShopCatalogText(
      JSON.stringify({
        items: [
          {
            id: "11111111-1111-4111-8111-111111111111",
            code: "frame_gold",
            kind: "avatar_frame",
            title: "Gold frame",
            price: 50,
            sortOrder: 10,
          },
          {
            id: "22222222-2222-4222-8222-222222222222",
            code: "../evil",
            kind: "background",
            title: "Bad",
            price: 1,
            sortOrder: 1,
          },
        ],
      }),
    );
    assert.equal(catalog.items.length, 1);
    assert.equal(catalog.items[0]?.code, "frame_gold");
  });

  it("marks reward items and treats items without the flag as sold", () => {
    const item = {
      id: "11111111-1111-4111-8111-111111111111",
      code: "frame_gold",
      kind: "avatar_frame",
      title: "Gold frame",
      price: 50,
      sortOrder: 10,
    };
    const { items } = parseShopCatalogText(
      JSON.stringify({
        items: [
          item,
          {
            ...item,
            id: "22222222-2222-4222-8222-222222222222",
            code: "complete_frame",
            price: 0,
            sortOrder: 10000,
            rewardOnly: true,
          },
        ],
      }),
    );
    assert.deepEqual(
      items.map((i) => [i.code, i.price, i.rewardOnly]),
      [
        ["frame_gold", 50, false],
        ["complete_frame", 0, true],
      ],
    );
  });

  it("accepts nameplates and badges and marks Ultimate items", () => {
    const item = {
      id: "11111111-1111-4111-8111-111111111111",
      title: "Item",
      price: 0,
      sortOrder: 1,
    };
    const { items } = parseShopCatalogText(
      JSON.stringify({
        items: [
          { ...item, code: "badge_movie", kind: "badge", ultimateOnly: true },
          { ...item, code: "plain_nameplate", kind: "nameplate" },
        ],
      }),
    );
    assert.deepEqual(
      items.map((i) => [i.code, i.kind, i.ultimateOnly]),
      [
        ["badge_movie", "badge", true],
        ["plain_nameplate", "nameplate", false],
      ],
    );
  });

  it("parses me wallet", () => {
    const me = parseGamificationMeText(
      JSON.stringify({
        pointsBalance: 120,
        ownedCodes: ["frame_gold", "BAD"],
        equipped: {
          background: "/storage/gemification/bg_stars.webp",
          avatarFrame: "/storage/gemification/frame_gold.webp",
          backdrop: null,
        },
      }),
    );
    assert.equal(me.pointsBalance, 120);
    assert.deepEqual(me.ownedCodes, ["frame_gold"]);
    assert.equal(me.equipped.background, "/storage/gemification/bg_stars.webp");
    assert.equal(me.equipped.backdrop, null);
  });
});

describe("shop image URLs", () => {
  it("uses the exact URL returned by the catalog and drops unsafe images", () => {
    const item = {
      id: "11111111-1111-4111-8111-111111111111",
      code: "frame_gold",
      kind: "avatar_frame",
      title: "Gold",
      price: 100,
      sortOrder: 10,
    };
    for (const url of [
      "/storage/gemification/custom.webp",
      "//evil.test/a.webp",
      null,
      undefined,
    ]) {
      const result = parseShopCatalogText(JSON.stringify({ items: [{ ...item, url }] }));
      assert.equal(
        result.items[0]?.url,
        typeof url === "string" && url.startsWith("/storage/") ? url : undefined,
      );
      assert.equal(result.items[0]?.code, "frame_gold");
    }
  });
});

it("equipment responses contain URLs, reject codes and keep empty slots null", () => {
  assert.deepEqual(
    parseEquippedText(
      JSON.stringify({
        background: "/storage/gemification/background_blue.webp",
        avatarFrame: "/storage/gemification/frame_gold.webp",
        backdrop: null,
        nameplate: "/storage/gamification/ultimate_emerald_nameplate.webp",
        badge: "/storage/gamification/badge_movie.webp",
      }),
    ),
    {
      background: "/storage/gemification/background_blue.webp",
      avatarFrame: "/storage/gemification/frame_gold.webp",
      backdrop: null,
      nameplate: "/storage/gamification/ultimate_emerald_nameplate.webp",
      badge: "/storage/gamification/badge_movie.webp",
    },
  );
  assert.deepEqual(
    parseEquippedText(
      JSON.stringify({
        background: "bg_blue",
        avatarFrame: "//evil.test/a.webp",
        backdrop: "/storage/../private.webp",
        nameplate: "//evil.test/a.webp",
      }),
    ),
    { background: null, avatarFrame: null, backdrop: null, nameplate: null, badge: null },
  );
});
