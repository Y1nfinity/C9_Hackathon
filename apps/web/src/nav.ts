import type { Editor } from "tldraw";
import { create } from "zustand";
import { useDraftStore } from "./store/draftStore";

// Which view is showing, and the Lab canvas editor so the Planner can reach it (to jump to a
// container, or to lay out a template). The Lab stays mounted while the Planner shows.

export type View = "lab" | "planner";

interface NavState {
  view: View;
  /** A container the Lab should show once it's visible. */
  focusContainerId: string | null;
  editor: Editor | null;
  /** A game the Planner should open, after a Promote from the Lab. */
  plannerTarget: { seriesId: string; gameNumber: number; openPlaybook: boolean } | null;
  go(view: View): void;
  openInPlanner(seriesId: string, gameNumber: number, openPlaybook: boolean): void;
  clearPlannerTarget(): void;
  showInLab(containerId: string): void;
  focused(): void;
  setEditor(editor: Editor | null): void;
}

export const useNav = create<NavState>((set) => ({
  view: "lab",
  focusContainerId: null,
  editor: null,
  plannerTarget: null,
  go: (view) => set({ view }),
  openInPlanner: (seriesId, gameNumber, openPlaybook) => {
    useDraftStore.getState().selectSeries(seriesId);
    set({ view: "planner", plannerTarget: { seriesId, gameNumber, openPlaybook } });
  },
  clearPlannerTarget: () => set({ plannerTarget: null }),
  showInLab: (containerId) => set({ view: "lab", focusContainerId: containerId }),
  focused: () => set({ focusContainerId: null }),
  setEditor: (editor) => set({ editor }),
}));

export const labEditor = (): Editor | null => useNav.getState().editor;
