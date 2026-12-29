import { useEffect, useState } from "react";
import { DraftStrip } from "./brand/DraftStrip";
import { LegalNote } from "./LegalNote";
import { useNav } from "./nav";
import { addTutorialPlan, EXAMPLE_PLAN } from "./lab/starters";
import { renamePlan } from "./lab/plans";
import { importAll } from "./planner/backup";
import { useDraftStore } from "./store/draftStore";
import { requestPersistence } from "./store/saveStatus";

// A judge or a coach opening the app for the first time sees a ready example rather than an empty
// canvas. Shown only while nothing has been made; dismissing it is remembered in this browser.

const DISMISSED = "draftgraph-first-run-dismissed";

/** Browser storage, or null where it's blocked (some private windows, embedded previews). */
function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch (err) {
    console.warn("Browser storage is unavailable, so the first-run offer will come back next time.", err);
    return null;
  }
}

export const wasDismissed = () => storage()?.getItem(DISMISSED) === "1";

function dismiss() {
  try {
    storage()?.setItem(DISMISSED, "1");
  } catch (err) {
    console.warn("Couldn't remember that the first-run offer was dismissed.", err);
  }
}

const EXAMPLE_TIMEOUT_MS = 15_000;

export function FirstRun() {
  const [hydrated, setHydrated] = useState(() => useDraftStore.persist.hasHydrated());
  const empty = useDraftStore((s) => Object.keys(s.containers).length === 0 && Object.keys(s.tokens).length === 0 && Object.keys(s.seriesPlans).length === 0);
  const editor = useNav((s) => s.editor);
  const [closed, setClosed] = useState(wasDismissed);
  const [state, setState] = useState<"idle" | "loading" | "failed">("idle");

  useEffect(() => useDraftStore.persist.onFinishHydration(() => setHydrated(true)), []);
  if (!hydrated || !empty || closed || !editor) return null;

  const finish = () => {
    dismiss();
    setClosed(true);
    useNav.getState().closeFirstRun();
  };

  const load = async () => {
    requestPersistence();
    setState("loading");
    try {
      const res = await fetch(`${import.meta.env.BASE_URL}example/draftgraph-example.json`, { signal: AbortSignal.timeout(EXAMPLE_TIMEOUT_MS) });
      if (!res.ok) throw new Error(String(res.status));
      importAll(await res.text());
      renamePlan(editor, editor.getCurrentPageId(), EXAMPLE_PLAN);
      finish();
    } catch (err) {
      console.warn("The example couldn't be loaded.", err);
      setState("failed");
    }
  };

  return (
    <div className="first-run" role="dialog" aria-labelledby="first-run-title">
      <DraftStrip height={34} label="" />
      <h2 id="first-run-title">New to DraftGraph?</h2>
      <p>
        Load a worked example: Cloud9 against Team Liquid in a Bo3 under Full Fearless. Game 1 won, game 2 lost, and a game plan sketched for the deciding game 3.
      </p>
      <p className="panel-hint">The draft ideas are made up; every number comes from real 2025-26 matches.</p>
      <p>Or learn the moves first: a tutorial board puts each step on a note beside containers to try it on.</p>
      {state === "failed" && <p className="field-note">The example couldn't be loaded. You can still start from an empty canvas.</p>}
      <div className="panel-actions-inline">
        <button type="button" className="panel-button panel-button-strong" disabled={state === "loading"} onClick={load}>
          {state === "loading" ? "Loading…" : "Load the example"}
        </button>
        <button
          type="button"
          className="panel-button"
          onClick={() => {
            requestPersistence();
            addTutorialPlan(editor, true);
            finish();
          }}
        >
          Show me how
        </button>
        <button
          type="button"
          className="link"
          onClick={() => {
            requestPersistence();
            finish();
          }}
        >
          Start empty
        </button>
      </div>
      <LegalNote />
    </div>
  );
}
