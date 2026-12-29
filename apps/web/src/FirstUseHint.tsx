import { type ReactNode, useEffect, useState } from "react";
import { wasDismissed } from "./FirstRun";
import { useDraftStore } from "./store/draftStore";

// One short hint the first time each view opens: the keys, and where Promote lives. "Got it"
// remembers it in this browser. Where storage is blocked, the hint comes back next visit.

export type HintId = "lab" | "planner" | "scouting" | "review";

const HINTS: Record<HintId, { title: string; body: ReactNode }> = {
  lab: {
    title: "Sketch a draft",
    body: (
      <>
        Drop champions in a container (<kbd>C</kbd>), and draw arrows for "if this happens". <b>Use for a game</b> makes it a game plan. The ? at the top right has the tutorial.
      </>
    ),
  },
  planner: {
    title: "Plan the series",
    body: <>Each game runs in four steps, left to right. Fearless locks carry over from game to game.</>,
  },
  scouting: {
    title: "Scout, then sketch",
    body: <>Click a champion to add it to your board as theirs.</>,
  },
  review: {
    title: "Look back",
    body: <>Each game is checked against the game plan it was drafted with.</>,
  },
};

const KEY = (id: HintId) => `draftgraph-hint-${id}`;

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch (err) {
    console.warn("Browser storage is unavailable, so first-use hints will come back next time.", err);
    return null;
  }
}

function remember(id: HintId) {
  try {
    storage()?.setItem(KEY(id), "1");
  } catch (err) {
    console.warn("Couldn't remember that a hint was dismissed.", err);
  }
}

const DISMISSED_EVENT = "draftgraph-hint-dismissed";
const RESET_EVENT = "draftgraph-hints-reset";

/** Bring every hint back (the header's ? menu). */
export function resetHints(): void {
  for (const id of Object.keys(HINTS) as HintId[]) {
    try {
      storage()?.removeItem(KEY(id));
    } catch (err) {
      console.warn("Couldn't clear a dismissed hint.", err);
    }
  }
  window.dispatchEvent(new CustomEvent(RESET_EVENT));
}

/** Dismiss a hint from elsewhere (opening the tutorial covers the Lab's). */
export function dismissHint(id: HintId): void {
  remember(id);
  window.dispatchEvent(new CustomEvent(DISMISSED_EVENT, { detail: id }));
}

export function FirstUseHint({ id, floating = false }: { id: HintId; floating?: boolean }) {
  const [seen, setSeen] = useState(() => storage()?.getItem(KEY(id)) === "1");
  useEffect(() => {
    const onDismiss = (e: Event) => (e as CustomEvent<HintId>).detail === id && setSeen(true);
    const onReset = () => setSeen(false);
    window.addEventListener(DISMISSED_EVENT, onDismiss);
    window.addEventListener(RESET_EVENT, onReset);
    return () => {
      window.removeEventListener(DISMISSED_EVENT, onDismiss);
      window.removeEventListener(RESET_EVENT, onReset);
    };
  }, [id]);
  // The Lab's hint waits for the first-run offer to be dealt with.
  const firstRunOpen = useDraftStore((s) => id === "lab" && Object.keys(s.containers).length === 0 && Object.keys(s.seriesPlans).length === 0) && !wasDismissed();
  if (seen || firstRunOpen) return null;
  const hint = HINTS[id];
  return (
    <aside className={`hint${floating ? " hint-floating" : ""}`} aria-label={`Tip: ${hint.title}`}>
      <div className="hint-text">
        <b>{hint.title}</b> {hint.body}
      </div>
      <button
        type="button"
        className="panel-button"
        onClick={() => {
          remember(id);
          setSeen(true);
        }}
      >
        Got it
      </button>
    </aside>
  );
}
