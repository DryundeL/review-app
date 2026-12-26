/**
 * На iPhone вне Mini App страницу прокручивает #root, а не окно: браузер Telegram
 * показывает документ и под своей верхней панелью, и лента была видна над шапкой.
 * Не body: vaul фиксирует его при открытии шторки, и позиция бы терялась.
 * Атрибут ставит public/telegram-bootstrap.js, стили — в app/styles/index.css.
 */
export function getScrollRoot(): HTMLElement | null {
  const page = window.document;
  return page?.documentElement.hasAttribute("data-root-scroll")
    ? page.getElementById("root")
    : null;
}

/** Источник события scroll и цель scrollTo/scrollBy для всей страницы. */
export function getPageScroller(): HTMLElement | Window {
  return getScrollRoot() ?? window;
}

export function getPageScrollY(): number {
  return getScrollRoot()?.scrollTop ?? window.scrollY;
}
