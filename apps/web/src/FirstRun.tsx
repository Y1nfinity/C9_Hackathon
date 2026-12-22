import { useEffect, useState } from "react";
import { useNav } from "./nav";
import { importAll } from "./planner/backup";
import { useDraftStore } from "./store/draftStore";

// A judge or a coach opening the app for the first time sees a ready example rather than an empty
// canvas. Shown only while nothing has been made; dismissing it is remembered in this browser.

const DISMISSED = "draftgraph-first-run-dismissed";

function wasDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISSED) === "1";
  } catch {
    return false;
  }
}

function dismiss() {
  try {
    localStorage.setItem(DISMISSED, "1");
  } catch {
    // Storage can be unavailable (private windows, embedded previews); the offer just comes back.
  }
}

export function FirstRun() {
  const [hydrated, setHydrated] = useState(() => useDraftStore.persist.hasHydrated());
  const empty = useDraftStore((s) => Object.keys(s.containers).length === 0 && Object.keys(s.tokens).length === 0 && Object.keys(s.seriesPlans).length === 0);
  const editor = useNav((s) => s.editor);
  const [closed, setClosed] = useState(wasDismissed);
  const [state, setState] = useState<"idle" | "loading" | "failed">("idle");

  useEffect(() => useDraftStore.persist.onFinishHydration(() => setHydrated(true)), []);
  if (!hydrated || !empty || closed || !editor) return null;

  const load = async () => {
    setState("loading");
    try {
      const res = await fetch(`${import.meta.env.BASE_URL}example/draftgraph-example.json`);
      if (!res.ok) throw new Error(String(res.status));
      importAll(await res.text());
      dismiss();
      setClosed(true);
    } catch {
      setState("failed");
    }
  };

  return (
    <div className="first-run" role="dialog" aria-labelledby="first-run-title">
      <h2 id="first-run-title">New to DraftGraph?</h2>
      <p>
        Load a worked example: Cloud9 against Team Liquid in a Bo3 under Full Fearless. Game 1 won, game 2 lost, and a playbook sketched for the deciding game 3.
      </p>
      <p className="panel-hint">The draft ideas are made up; every number comes from real 2025-26 matches.</p>
      {state === "failed" && <p className="field-note">The example couldn't be loaded. You can still start from an empty canvas.</p>}
      <div className="panel-actions-inline">
        <button type="button" className="panel-button panel-button-strong" disabled={state === "loading"} onClick={load}>
          {state === "loading" ? "Loading…" : "Load the example"}
        </button>
        <button
          type="button"
          className="panel-button"
          onClick={() => {
            dismiss();
            setClosed(true);
          }}
        >
          Start empty
        </button>
      </div>
    </div>
  );
}
