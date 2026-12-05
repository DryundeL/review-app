import darkLogoUrl from "@/assets/review-hub-logo.webp";
import lightLogoUrl from "@/assets/review-hub-logo-light.webp";
import { cn } from "@/shared/lib/cn";
import "./BrandLogo.css";

/**
 * Логотип под текущую тему. Тема — атрибут data-theme на <html>, который
 * ставится до гидратации, поэтому версии переключает CSS, а не React: так SSR
 * и клиент рендерят одинаковую разметку.
 *
 * Обычный <img>, а не AppImage: скелетон логотипу не нужен, а AppImage считает
 * ещё не начатую lazy-загрузку ошибкой. loading="lazy" нужен, чтобы скрытая
 * версия (display: none) не скачивалась.
 */
export function BrandLogo({ className }: { className?: string }) {
  return (
    <>
      <img
        className={cn("brand-logo", "brand-logo--dark", className)}
        src={darkLogoUrl}
        alt="Review Hub"
        width={768}
        height={256}
        loading="lazy"
        decoding="async"
      />
      <img
        className={cn("brand-logo", "brand-logo--light", className)}
        src={lightLogoUrl}
        alt="Review Hub"
        width={768}
        height={256}
        loading="lazy"
        decoding="async"
      />
    </>
  );
}
