import { Link } from "react-router-dom";
import type { ListKind, ListScope } from "@/entities/list";
import { ListsFeed } from "@/widgets/ListsFeed";
import type { ListsSub } from "../model/profileTabs";
import { tr } from "@/shared/i18n";

function draftSections(): { kind: ListKind; title: string; empty: string }[] {
  return [
    {
      kind: "results",
      title: tr("Топы", "Tops"),
      empty: tr("Черновиков топов нет.", "No top drafts."),
    },
    {
      kind: "templates",
      title: tr("Шаблоны", "Templates"),
      empty: tr("Черновиков шаблонов нет.", "No template drafts."),
    },
  ];
}

export function ProfileLists({
  userId,
  isOwn,
  sub,
}: {
  userId: string;
  isOwn: boolean;
  sub: ListsSub;
}) {
  return (
    <div className="profile-page__lists">
      {isOwn ? (
        <Link className="profile-page__lists-link" to="/my-lists">
          {tr("Управлять топами и шаблонами", "Manage tops and templates")}
        </Link>
      ) : null}
      {sub === "drafts" && isOwn ? (
        // Черновики видны только владельцу и отдаются только приватным эндпоинтом.
        draftSections().map((section) => (
          <section
            key={section.kind}
            aria-labelledby={`profile-lists-drafts-${section.kind}`}
          >
            <h2
              id={`profile-lists-drafts-${section.kind}`}
              className="profile-page__lists-title"
            >
              {section.title}
            </h2>
            <ListsFeed
              scope={{ kind: section.kind, owner: "me" }}
              filters={{ status: "draft" }}
              emptyState={<p>{section.empty}</p>}
            />
          </section>
        ))
      ) : (
        <PublishedLists
          userId={userId}
          kind={sub === "templates" ? "templates" : "results"}
        />
      )}
    </div>
  );
}

function PublishedLists({ userId, kind }: { userId: string; kind: ListKind }) {
  const scope: ListScope = { kind, owner: { userId } };
  return (
    <ListsFeed
      scope={scope}
      filters={{}}
      notFoundText={tr(
        "Списки недоступны: профиль закрыт",
        "Lists are unavailable: the profile is private",
      )}
    />
  );
}
