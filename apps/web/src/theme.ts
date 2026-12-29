import { useSyncExternalStore } from "react";

// Light, dark or the device's setting. The choice is saved in this browser; the resolved theme is
// set as data-theme on <html>, where the stylesheet's dark tokens key off it. tldraw follows via
// LabCanvas.

export type ThemeChoice = "system" | "light" | "dark";
export type Theme = "light" | "dark";

const KEY = "draftgraph-theme";
const listeners = new Set<() => void>();
const media = typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;

function readChoice(): ThemeChoice {
  try {
    const saved = localStorage.getItem(KEY);
    return saved === "light" || saved === "dark" ? saved : "system";
  } catch {
    return "system";
  }
}

let choice: ThemeChoice = readChoice();

export function resolveTheme(c: ThemeChoice, deviceDark: boolean): Theme {
  return c === "system" ? (deviceDark ? "dark" : "light") : c;
}

function current(): Theme {
  return resolveTheme(choice, Boolean(media?.matches));
}

function apply() {
  if (typeof document !== "undefined") document.documentElement.dataset.theme = current();
  for (const l of listeners) l();
}

export function setThemeChoice(next: ThemeChoice) {
  choice = next;
  try {
    if (next === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, next);
  } catch (err) {
    console.warn("Couldn't save the theme choice in this browser; it lasts until the tab closes.", err);
  }
  apply();
}

media?.addEventListener("change", apply);
apply();

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useThemeChoice(): ThemeChoice {
  return useSyncExternalStore(subscribe, () => choice);
}

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, current);
}
