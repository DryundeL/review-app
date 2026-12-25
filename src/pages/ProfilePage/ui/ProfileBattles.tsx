import { Link } from "react-router-dom";
import { tr } from "@/shared/i18n";
import { BattlesFeed } from "@/widgets/BattlesFeed";

export function ProfileBattles({ userId, isOwn }: { userId: string; isOwn: boolean }) {
  return (
    <BattlesFeed
      userId={userId}
      emptyState={
        isOwn ? (
          <>
            <p>{tr("Битв пока нет.", "No battles yet.")}</p>
            <Link to="/battles/new">{tr("Создать первую", "Create the first one")}</Link>
          </>
        ) : (
          <p>{tr("У пользователя пока нет битв.", "This user has no battles yet.")}</p>
        )
      }
    />
  );
}
