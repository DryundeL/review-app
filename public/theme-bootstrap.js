// Runs in <head> before the body: applies the theme saved on this device so the
// first paint has the right colors. The key, values and colors mirror
// src/shared/theme; the account setting arrives after login and overrides this.
(function () {
  var COLORS = { dark: "#0a0c0b", light: "#e9edea" };
  var preference = null;
  try {
    preference = window.localStorage.getItem("review-hub:theme");
  } catch (_error) {
    // Storage can be blocked; the default theme stays.
  }
  if (preference !== "system" && preference !== "light") return;
  var theme = "light";
  if (preference === "system") {
    var media = window.matchMedia && window.matchMedia("(prefers-color-scheme: light)");
    theme = media && media.matches ? "light" : "dark";
  }
  var root = document.documentElement;
  root.setAttribute("data-theme", theme);
  root.style.colorScheme = theme;
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", COLORS[theme]);
})();
