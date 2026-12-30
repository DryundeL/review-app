import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { tr } from "@/shared/i18n";
import { isInsideTelegram } from "@/shared/platform";
import "./UltimateNote.css";

/** A line in a form about what the subscription adds. A new tab keeps the form; Telegram has no tabs. */
export function UltimateNote({ children }: { children: ReactNode }) {
  const newTab = isInsideTelegram() ? {} : { target: "_blank", rel: "noopener" };
  return (
    <p className="ultimate-note">
      {children}{" "}
      <Link to="/ultimate" {...newTab}>
        {tr("Подробнее", "Learn more")}
      </Link>
    </p>
  );
}
