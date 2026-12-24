import { type ReactNode, useState } from "react";
import { wasDismissed } from "./FirstRun";
import { useDraftStore } from "./store/draftStore";

// One short hint the first time each view opens: the keys, and where Promote lives. "Got it"
// remembers it in this browser. Where storage is blocked, the hint comes back next visit.

export type HintId = "lab" | "planner" | "live" | "scouting" | "review";

const HINTS: Record<HintId, { title: string; body: ReactNode }> = {
  lab: {
    title: "Sketch a plan",
    body: (
      <>
        Drag champions onto the canvas, press <kbd>F</kbd> to draw a container around them, and label them with the bar that appears. Draw an arrow between containers for "if this happens". When a line is ready, <b>Promote to a playbook</b> from the Reading tab.
      </>
    ),
  },
  planner: {
    title: "Plan the series",
    body: <>Choose side and pick order for each game (the advisor helps), then Start live draft. Fearless locks carry from game to game, and the budget shows what each player has left.</>,
  },
  live: {
    title: "Draft by keyboard",
    body: (
      <>
        Type a champion and press <kbd>Enter</kbd>. <kbd>Tab</kbd> moves through matches, <kbd>Space</kbd> on an empty field skips a ban, <kbd>Backspace</kbd> undoes.
      </>
    ),
  },
  scouting: {
    title: "Scout, then sketch",
    body: <>Click any champion to drop it into the Lab as theirs. "Comfort picks to a Lab container" builds one container from every player's pool.</>,
  },
  review: {
    title: "Look back",
    body: <>Each game is read against the plan it was drafted with. Grade the draft, and carry notes into scouting for the next time you meet this team.</>,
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

export function FirstUseHint({ id, floating = false }: { id: HintId; floating?: boolean }) {
  const [seen, setSeen] = useState(() => storage()?.getItem(KEY(id)) === "1");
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
