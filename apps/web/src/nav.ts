import type { Editor } from "tldraw";
import { create } from "zustand";
import type { SharePack } from "./share/pack";
import { useDraftStore } from "./store/draftStore";

// Which view is showing, and the Lab canvas editor so the Planner can reach it (to jump to a
// container, or to lay out a template). The Lab stays mounted while the Planner shows.

export type View = "lab" | "planner" | "scouting";

interface NavState {
  view: View;
  /** A container the Lab should show once it's visible. */
  focusContainerId: string | null;
  /** Or shapes (tokens added from Scouting) the Lab should show and select. */
  focusShapeIds: readonly string[] | null;
  /** A series someone shared, open read-only over the coach's own work. Never saved. */
  shared: SharePack | null;
  shareError: string | null;
  editor: Editor | null;
  /** The team the Scouting view shows. */
  scoutTeamId: string | null;
  /** The first-run offer was answered this visit (it also remembers that in the browser). */
  firstRunClosed: boolean;
  /** A container whose "Use for a game" was pressed on the canvas: the side panel opens it. */
  promoteRequest: string | null;
  /** A game the Planner should open, after a Promote from the Lab. */
  plannerTarget: { seriesId: string; gameNumber: number; openPlaybook: boolean } | null;
  go(view: View): void;
  openInPlanner(seriesId: string, gameNumber: number, openPlaybook: boolean): void;
  scout(teamId: string | null): void;
  clearPlannerTarget(): void;
  showInLab(containerId: string): void;
  showShapesInLab(shapeIds: readonly string[]): void;
  openShared(pack: SharePack): void;
  closeShared(error?: string): void;
  focused(): void;
  setEditor(editor: Editor | null): void;
  closeFirstRun(): void;
  askPromote(containerId: string | null): void;
}

export const useNav = create<NavState>((set) => ({
  view: "lab",
  focusContainerId: null,
  focusShapeIds: null,
  shared: null,
  shareError: null,
  editor: null,
  plannerTarget: null,
  scoutTeamId: null,
  firstRunClosed: false,
  promoteRequest: null,
  go: (view) => set({ view }),
  openInPlanner: (seriesId, gameNumber, openPlaybook) => {
    useDraftStore.getState().selectSeries(seriesId);
    set({ view: "planner", plannerTarget: { seriesId, gameNumber, openPlaybook } });
  },
  clearPlannerTarget: () => set({ plannerTarget: null }),
  scout: (teamId) => set((s) => ({ view: "scouting", scoutTeamId: teamId ?? s.scoutTeamId })),
  showInLab: (containerId) => set({ view: "lab", focusContainerId: containerId, focusShapeIds: null }),
  showShapesInLab: (shapeIds) => set({ view: "lab", focusContainerId: null, focusShapeIds: shapeIds }),
  openShared: (pack) => set({ shared: pack, shareError: null }),
  closeShared: (error) => set({ shared: null, shareError: error ?? null }),
  focused: () => set({ focusContainerId: null, focusShapeIds: null }),
  setEditor: (editor) => set({ editor }),
  closeFirstRun: () => set({ firstRunClosed: true }),
  askPromote: (promoteRequest) => set({ promoteRequest }),
}));

export const labEditor = (): Editor | null => useNav.getState().editor;
