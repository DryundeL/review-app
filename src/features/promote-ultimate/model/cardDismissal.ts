const KEY = "review-hub:ultimate-card-hidden-at";
const HIDE_MS = 30 * 24 * 60 * 60 * 1000;

export function isUltimateCardHidden(): boolean {
  try {
    const passed = Date.now() - Number(localStorage.getItem(KEY));
    // A date from the future (the clock was moved) must not hide the card for years.
    return passed >= 0 && passed < HIDE_MS;
  } catch {
    return false;
  }
}

export function hideUltimateCard(): void {
  try {
    localStorage.setItem(KEY, String(Date.now()));
  } catch {
    // Stays hidden until the page is reloaded.
  }
}
