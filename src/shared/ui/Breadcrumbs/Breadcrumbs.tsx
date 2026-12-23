import { Link } from "react-router-dom";
import { tr } from "@/shared/i18n";
import "./Breadcrumbs.css";

export type Crumb = { label: string; to: string };

/** Путь к странице. Саму страницу в него не включаем: её название — в заголовке рядом. */
export function Breadcrumbs({ items }: { items: Crumb[] }) {
  return (
    <nav className="breadcrumbs" aria-label={tr("Путь к странице", "Breadcrumbs")}>
      <ol>
        {items.map((item) => (
          <li key={item.to}>
            <Link to={item.to}>{item.label}</Link>
          </li>
        ))}
      </ol>
    </nav>
  );
}
