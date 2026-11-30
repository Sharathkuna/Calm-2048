// Appearance: "auto" follows the phone's light/dark setting; "light"/"dark" override it.
import { callNative, hasPlugin } from "./native.js";

const KEY = "calm2048.theme";
const root = document.documentElement;
const media = window.matchMedia("(prefers-color-scheme: dark)");

export function getThemeChoice() {
  try {
    const t = JSON.parse(localStorage.getItem(KEY));
    return t === "light" || t === "dark" ? t : "auto";
  } catch {
    return "auto";
  }
}

export function isDarkActive() {
  const c = getThemeChoice();
  return c === "dark" || (c === "auto" && media.matches);
}

// Keeps the browser/Android system bars in step with the page colours.
function syncSystemBars() {
  const bg = getComputedStyle(root).getPropertyValue("--bg").trim() || "#F4F1EC";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", bg);
  if (hasPlugin("StatusBar")) {
    const dark = isDarkActive();
    callNative("StatusBar", "setStyle", { style: dark ? "DARK" : "LIGHT" }).catch(() => {});
    callNative("StatusBar", "setBackgroundColor", { color: bg }).catch(() => {});
  }
}

export function applyTheme(choice, { animate = false, persist = true } = {}) {
  if (animate) {
    root.classList.add("theme-anim");
    setTimeout(() => root.classList.remove("theme-anim"), 350);
  }
  if (choice === "light" || choice === "dark") root.dataset.theme = choice;
  else delete root.dataset.theme;
  if (persist) {
    try { localStorage.setItem(KEY, JSON.stringify(choice)); } catch { /* ignore */ }
  }
  syncSystemBars();
}

// Re-sync when the phone switches light/dark while the player is on "Auto".
media.addEventListener("change", () => {
  if (getThemeChoice() === "auto") syncSystemBars();
});

export function initTheme() {
  applyTheme(getThemeChoice(), { persist: false });
}
