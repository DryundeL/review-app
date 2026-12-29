import { Link } from "react-router-dom";
import type { BattleAuthor } from "@/entities/battle";
import { tr } from "@/shared/i18n";
import { UserAvatar, UserName } from "@/shared/ui";
import "./BattleCard.css";

export function BattleAuthorLink({ author }: { author: BattleAuthor }) {
  const username = author.username.trim();
  const label = username ? `@${username}` : tr("Автор", "Author");
  return (
    <Link className="battle-author" to={`/profiles/${author.id}`}>
      <UserAvatar
        className="battle-author__avatar"
        label={label}
        photoUrl={author.photoUrl}
        frameUrl={author.avatarFrame}
      />
      <UserName
        className="battle-author__name"
        nameplate={author.nameplate}
        badge={author.badge}
      >
        {label}
      </UserName>
    </Link>
  );
}
