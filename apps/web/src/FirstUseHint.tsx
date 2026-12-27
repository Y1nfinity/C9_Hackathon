import { type ReactNode, useEffect, useState } from "react";
import { wasDismissed } from "./FirstRun";
import { useDraftStore } from "./store/draftStore";

// One short hint the first time each view opens: the keys, and where Promote lives. "Got it"
// remembers it in this browser. Where storage is blocked, the hint comes back next visit.

export type HintId = "lab" | "planner" | "scouting" | "review";

const HINTS: Record<HintId, { title: string; body: ReactNode }> = {
  lab: {
    title: "Sketch a plan",
    body: (
      <>
        Drag champions onto the canvas and press <kbd>C</kbd> to draw a container around them. An arrow between containers means "if this happens". To turn a container into a game plan, use <b>Promote to a playbook</b> in the Reading tab. The plan menu at the top left keeps separate plans and has a tutorial.
      </>
    ),
  },
  planner: {
    title: "Plan the series",
    body: <>Set side and pick order for each game, then start the live draft. Fearless locks carry over from game to game.</>,
  },
  scouting: {
    title: "Scout, then sketch",
    body: <>Click a champion to add it to the Lab as theirs, or send every player's comfort picks to the Lab at once.</>,
  },
  review: {
    title: "Look back",
    body: <>Each game is checked against the plan it was drafted with. Notes can go to the scouting page for the next time you play this team.</>,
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

/** Dismiss a hint from elsewhere (opening the tutorial covers the Lab's). */
export function dismissHint(id: HintId): void {
  remember(id);
  window.dispatchEvent(new CustomEvent(DISMISSED_EVENT, { detail: id }));
}

export function FirstUseHint({ id, floating = false }: { id: HintId; floating?: boolean }) {
  const [seen, setSeen] = useState(() => storage()?.getItem(KEY(id)) === "1");
  useEffect(() => {
    const onDismiss = (e: Event) => (e as CustomEvent<HintId>).detail === id && setSeen(true);
    window.addEventListener(DISMISSED_EVENT, onDismiss);
    return () => window.removeEventListener(DISMISSED_EVENT, onDismiss);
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
