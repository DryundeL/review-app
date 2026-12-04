import { useAuthSession } from "@/features/auth";
import { AchievementsBoardPage } from "@/widgets/AchievementsStrip";
import "./AchievementsPage.css";
import { tr } from "@/shared/i18n";

export function AchievementsPage() {
  const { profile } = useAuthSession();

  if (!profile) return null;

  return (
    <section className="screen achievements-page">
      <h1 className="achievements-page__title">{tr("Достижения", "Achievements")}</h1>
      <AchievementsBoardPage profileId={profile.id} />
    </section>
  );
}
