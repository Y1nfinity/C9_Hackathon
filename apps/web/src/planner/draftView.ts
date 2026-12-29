import { useSyncExternalStore } from "react";

// How a draft is laid out in the Planner and the live draft: in pick order (one strip, B1 R1
// B2 ...) or by side (blue left, red right, as on a broadcast). Kept in this browser.

export type DraftView = "order" | "side";

const KEY = "draftgraph-draft-view";
const listeners = new Set<() => void>();

function read(): DraftView {
  try {
    return localStorage.getItem(KEY) === "side" ? "side" : "order";
  } catch {
    return "order";
  }
}

let view: DraftView = read();

export function setDraftView(next: DraftView) {
  view = next;
  try {
    localStorage.setItem(KEY, next);
  } catch (err) {
    console.warn("Couldn't save the draft view in this browser; it lasts until the tab closes.", err);
  }
  for (const l of listeners) l();
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useDraftView(): DraftView {
  return useSyncExternalStore(subscribe, () => view);
}
