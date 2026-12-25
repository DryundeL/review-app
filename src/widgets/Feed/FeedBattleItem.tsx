import { reportBattle } from "@/entities/battle";
import type { FeedBattleSummary } from "@/entities/review";
import { ReportListControl } from "@/features/report-list";
import { BattleCard } from "@/widgets/BattleCard";
import { backdropStyle } from "./backdropStyle";
import { FeedAuthor } from "./FeedAuthor";
import "./Feed.css";
import "./FeedListItem.css";
import { tr } from "@/shared/i18n";

type FeedBattleItemProps = {
  battle: FeedBattleSummary;
  viewerId: string | null;
};

export function FeedBattleItem({ battle, viewerId }: FeedBattleItemProps) {
  const backdrop = battle.author.backdrop;
  const canReport = viewerId !== null && viewerId !== battle.authorId;

  return (
    <div className="feed-item">
      <FeedAuthor authorId={battle.authorId} author={battle.author} viewerId={viewerId} />
      <div
        className={backdrop ? "shop-list-backdrop" : undefined}
        // Подложки — тёмные картинки: поверх них всегда тёмная палитра.
        data-theme={backdrop ? "dark" : undefined}
        style={backdropStyle(backdrop)}
      >
        <BattleCard
          battle={battle}
          badge={
            <span className="feed-list__badge feed-list__badge--format">
              {tr("Битва мнений", "Opinion battle")}
            </span>
          }
          action={
            canReport ? (
              <ReportListControl submit={(reason) => reportBattle(battle.id, reason)} />
            ) : null
          }
        />
      </div>
    </div>
  );
}
