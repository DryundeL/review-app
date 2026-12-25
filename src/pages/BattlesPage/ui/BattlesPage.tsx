import { Link } from "react-router-dom";
import { useAuthSession } from "@/features/auth";
import { usePageMeta } from "@/shared/hooks";
import { tr } from "@/shared/i18n";
import { metaForPath } from "@/shared/lib/pageMeta";
import { loginPath } from "@/shared/lib/returnPath";
import { Button } from "@/shared/ui";
import { BattlesFeed } from "@/widgets/BattlesFeed";
import "./BattlesPage.css";

export function BattlesPage() {
  const { profile } = useAuthSession();
  usePageMeta(metaForPath("/battles"));

  return (
    <section className="battles-page">
      <header className="battles-page__header">
        <h1 className="battles-page__title">{tr("Битвы мнений", "Opinion battles")}</h1>
        <Button asChild variant="secondary" className="battles-page__create">
          <Link to={profile ? "/battles/new" : loginPath("/battles/new")}>
            {tr("Создать", "Create")}
          </Link>
        </Button>
      </header>
      <BattlesFeed
        emptyState={
          <p>{tr("Битв пока нет. Станьте первым.", "No battles yet. Be the first.")}</p>
        }
      />
    </section>
  );
}
