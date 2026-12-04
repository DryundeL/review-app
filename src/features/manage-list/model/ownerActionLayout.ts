import { tr } from "../../../shared/i18n/index.ts";
export type OwnerActionId =
  "edit" | "publish" | "share" | "toggleVisibility" | "unpublish" | "copy" | "delete";

type ActionLayout = { primary: OwnerActionId[]; more: OwnerActionId[] };

const DRAFT: ActionLayout = { primary: ["edit", "publish"], more: ["copy", "delete"] };
const PUBLISHED: ActionLayout = {
  primary: ["edit", "share"],
  more: ["toggleVisibility", "unpublish", "copy", "delete"],
};

/** На виду не больше двух действий, остальное — в «⋯». */
export function ownerActionLayout(status: "draft" | "published"): ActionLayout {
  return status === "draft" ? DRAFT : PUBLISHED;
}

export function toggleVisibilityLabel(visibility: "public" | "unlisted"): string {
  return visibility === "unlisted"
    ? tr("Показать всем", "Show to everyone")
    : tr("Только по ссылке", "Link only");
}
