import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { createServer } from "vite";

test("cosmetic URLs render directly without catalog lookup or changes to photos", async () => {
  const vite = await createServer({
    server: { middlewareMode: true },
    appType: "custom",
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  try {
    const { UserAvatar } = await vite.ssrLoadModule(
      "/src/shared/ui/UserAvatar/UserAvatar.tsx",
    );
    const render = (frameUrl) =>
      renderToString(
        createElement(UserAvatar, {
          label: "Author",
          photoUrl: "https://cdn.example/avatar.jpg",
          frameUrl,
        }),
      );
    const html = render("/storage/gemification/direct-frame.webp");
    assert.ok(html.includes('src="/storage/gemification/direct-frame.webp"'));
    assert.ok(html.includes('src="https://cdn.example/avatar.jpg"'));
    assert.ok(!render(undefined).includes("user-avatar-frame__ring"));
    assert.ok(!render("frame_gold").includes("user-avatar-frame__ring"));
    assert.ok(!render("//evil.test/a.webp").includes("user-avatar-frame__ring"));
    assert.equal(client.getQueryData(["shop-catalog"]), undefined);

    const { UserName } = await vite.ssrLoadModule("/src/shared/ui/UserName/UserName.tsx");
    const renderName = (props) =>
      renderToString(
        createElement(UserName, { className: "row__name", ...props }, "@ann"),
      );
    const plain = '<span class="row__name">@ann</span>';
    assert.equal(renderName({}), plain);
    assert.equal(
      renderName({ nameplate: "//evil.test/a.webp", badge: "badge_movie" }),
      plain,
    );
    const styled = renderName({
      nameplate: "/storage/gamification/ultimate_emerald_nameplate.webp",
      badge: "/storage/gamification/badge_movie.webp",
    });
    assert.ok(styled.includes("@ann"));
    assert.ok(styled.includes("row__name"));
    assert.ok(
      styled.includes(
        "url(&quot;/storage/gamification/ultimate_emerald_nameplate.webp&quot;)",
      ),
    );
    const images = styled.match(/<img[^>]*>/g);
    assert.equal(images.length, 1);
    assert.ok(images[0].includes('src="/storage/gamification/badge_movie.webp"'));
    assert.ok(images[0].includes('alt=""'));
    assert.ok(images[0].includes('aria-hidden="true"'));
    const { ShopPage } = await vite.ssrLoadModule("/src/pages/ShopPage/ui/ShopPage.tsx");
    client.setQueryData(["shop-catalog"], {
      items: [
        {
          id: "b0000001-0001-4000-8000-000000000001",
          code: "frame_gold",
          url: "/storage/gemification/catalog-custom.webp",
          kind: "avatar_frame",
          title: "Gold",
          price: 100,
          sortOrder: 10,
        },
        {
          id: "b0000001-0001-4000-8000-000000000002",
          code: "plain_nameplate",
          url: "/storage/gamification/plain_nameplate.webp",
          kind: "nameplate",
          title: "Plain",
          price: 100,
          sortOrder: 20,
        },
        {
          id: "b0000001-0001-4000-8000-000000000003",
          code: "badge_movie",
          url: "/storage/gamification/badge_movie.webp",
          kind: "badge",
          title: "Movie",
          price: 100,
          sortOrder: 30,
        },
      ],
    });
    client.setQueryData(["gamification-me"], {
      pointsBalance: 100,
      ownedCodes: [],
      equipped: { background: null, avatarFrame: null, backdrop: null },
    });
    const renderShop = () =>
      renderToString(
        createElement(
          QueryClientProvider,
          { client },
          createElement(MemoryRouter, null, createElement(ShopPage)),
        ),
      );
    const shop = renderShop();
    assert.ok(shop.includes("/storage/gemification/catalog-custom.webp"));
    assert.ok(shop.includes("Плашки"));
    assert.ok(shop.includes("/storage/gamification/plain_nameplate.webp"));
    assert.ok(shop.includes("Значки"));
    assert.ok(shop.includes("/storage/gamification/badge_movie.webp"));
    client.setQueryData(["gamification-me"], {
      pointsBalance: 100,
      ownedCodes: ["frame_gold", "plain_nameplate", "badge_movie"],
      equipped: {
        background: null,
        avatarFrame: "/storage/gemification/catalog-custom.webp",
        backdrop: null,
        nameplate: "/storage/gamification/plain_nameplate.webp",
        badge: "/storage/gamification/badge_movie.webp",
      },
    });
    const equippedShop = renderShop();
    assert.equal(equippedShop.match(/Снять/g).length, 3);
    assert.ok(!equippedShop.includes("Надеть"));

    const ultimateFrame = "/storage/gamification/ultimate_emerald_frame.webp";
    client.setQueryData(["shop-catalog"], {
      items: [
        {
          id: "c0000001-0001-4000-8000-000000000001",
          code: "ultimate_emerald_frame",
          url: ultimateFrame,
          kind: "avatar_frame",
          title: "Emerald",
          price: 0,
          sortOrder: 9000,
          rewardOnly: false,
          ultimateOnly: true,
        },
      ],
    });
    const renderUltimate = (active, avatarFrame = null) => {
      client.setQueryData(["gamification-me"], {
        pointsBalance: 100,
        ownedCodes: [],
        equipped: { background: null, avatarFrame, backdrop: null },
      });
      client.setQueryData(["ultimate"], { active });
      return renderShop();
    };
    const locked = renderUltimate(false);
    assert.match(locked, /shop-page__price"><svg[^]*?<\/svg>По подписке</);
    assert.match(locked, /<a[^>]*href="\/ultimate"/);
    assert.doesNotMatch(locked, /Надеть|Купить|0 очк/);
    const unlocked = renderUltimate(true);
    assert.match(unlocked, /shop-page__price"><svg[^]*?<\/svg>По подписке</);
    assert.match(unlocked, /Надеть/);
    assert.doesNotMatch(unlocked, /href="\/ultimate"/);
    // Equipped before the subscription ended: it can still be taken off.
    assert.match(renderUltimate(false, ultimateFrame), /Снять/);

    const { equipCosmetics } = await vite.ssrLoadModule(
      "/src/entities/gamification/api/gamificationApi.ts",
    );
    const originalFetch = globalThis.fetch;
    let requestBody;
    try {
      globalThis.fetch = async (_url, init) => {
        requestBody = JSON.parse(init.body);
        return new Response(
          JSON.stringify({ avatarFrame: "/storage/gemification/frame_gold.webp" }),
          { headers: { "Content-Type": "application/json" } },
        );
      };
      const result = await equipCosmetics({ avatarFrame: "frame_gold" });
      assert.deepEqual(requestBody, { avatarFrame: "frame_gold" });
      assert.equal(result.avatarFrame, "/storage/gemification/frame_gold.webp");
      await equipCosmetics({ nameplate: "plain_nameplate", badge: null });
      assert.deepEqual(requestBody, { nameplate: "plain_nameplate", badge: null });
    } finally {
      globalThis.fetch = originalFetch;
    }

    const { AchievementsBoardPage } = await vite.ssrLoadModule(
      "/src/widgets/AchievementsStrip/AchievementsStrip.tsx",
    );
    const profileId = "11111111-1111-4111-8111-111111111111";
    client.setQueryData(["profile-achievements", profileId], {
      achievements: [
        {
          code: "first_review",
          url: "/storage/achevments/achievement-custom.webp",
          title: "First",
          description: "",
          progress: 0,
          current: 0,
          target: 1,
        },
      ],
    });
    const achievements = renderToString(
      createElement(
        QueryClientProvider,
        { client },
        createElement(AchievementsBoardPage, { profileId }),
      ),
    );
    assert.ok(achievements.includes('src="/storage/achevments/achievement-custom.webp"'));
  } finally {
    client.clear();
    await vite.close();
  }
});
