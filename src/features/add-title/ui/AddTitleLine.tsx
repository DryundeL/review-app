import { useAuthSession } from "@/features/auth";
import { UltimateNote, useWithoutUltimate } from "@/features/promote-ultimate";
import { tr } from "@/shared/i18n";
import "./AddTitle.css";

/** The line under a list of titles; without the subscription it tells about Ultimate. */
export function AddTitleLine({ onOpen }: { onOpen: () => void }) {
  const { phase } = useAuthSession();
  const withoutUltimate = useWithoutUltimate();
  if (phase !== "authenticated" || withoutUltimate)
    return (
      <div className="add-title-line">
        <UltimateNote>
          {tr(
            "Нет нужного? С review-hub ultimate его можно добавить по ссылке.",
            "Not here? With review-hub ultimate you can add it by a link.",
          )}
        </UltimateNote>
      </div>
    );
  return (
    <button type="button" className="add-title-line" onClick={onOpen}>
      {tr("Нет нужного? Добавить по ссылке", "Not here? Add by a link")}
    </button>
  );
}
