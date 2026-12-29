import { lazy, Suspense, useEffect } from "react";
import { FirstRun } from "./FirstRun";
import { LabCanvas } from "./lab/LabCanvas";
import { DraftStrip } from "./brand/DraftStrip";
import { useNav } from "./nav";
import { packFromFragment } from "./share/pack";
import { HelpMenu } from "./HelpMenu";
import { SaveControl } from "./SaveControl";

// The Planner (with React Flow) loads the first time it's opened, so the Lab starts sooner.
const PlannerView = lazy(() => import("./planner/PlannerView").then((m) => ({ default: m.PlannerView })));
const SharedView = lazy(() => import("./share/SharedView").then((m) => ({ default: m.SharedView })));
const ScoutingView = lazy(() => import("./scouting/ScoutingView").then((m) => ({ default: m.ScoutingView })));

export function App() {
  const view = useNav((s) => s.view);
  const go = useNav((s) => s.go);
  const shared = useNav((s) => s.shared);
  const shareError = useNav((s) => s.shareError);

  // A share link carries the series in its #fragment: open it read-only over the coach's own work.
  useEffect(() => {
    const open = () => {
      packFromFragment(location.hash)
        .then((pack) => pack && useNav.getState().openShared(pack))
        .catch((err: unknown) => useNav.getState().closeShared(err instanceof Error ? err.message : "That share link couldn't be opened."));
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, []);

  return (
    <div className="app">
      <header className="app-header">
        <span className="app-title">
          <DraftStrip height={22} label="" />
          DraftGraph
        </span>
        <nav className="app-nav" aria-label="Views">
          <button type="button" aria-pressed={!shared && view === "lab"} disabled={shared !== null} title={shared ? "Close the shared series first" : undefined} onClick={() => go("lab")}>
            Lab
          </button>
          <button type="button" aria-pressed={!shared && view === "planner"} disabled={shared !== null} title={shared ? "Close the shared series first" : undefined} onClick={() => go("planner")}>
            Planner
          </button>
          <button type="button" aria-pressed={!shared && view === "scouting"} disabled={shared !== null} title={shared ? "Close the shared series first" : undefined} onClick={() => go("scouting")}>
            Scouting
          </button>
        </nav>
        <SaveControl />
        <HelpMenu />
      </header>
      {shareError && (
        <p className="share-error" role="alert">
          {shareError}{" "}
          <button type="button" className="link" onClick={() => useNav.getState().closeShared()}>
            Dismiss
          </button>
        </p>
      )}
      {shared && (
        <main className="app-main app-shared">
          <Suspense fallback={<p className="planner-loading">Opening the shared series…</p>}>
            <SharedView pack={shared} />
          </Suspense>
        </main>
      )}
      {/* The Lab stays mounted so its canvas, sync and undo history survive a visit to the Planner. */}
      <main className="app-main" hidden={view !== "lab" || shared !== null}>
        <LabCanvas />
      </main>
      {!shared && <FirstRun />}
      {!shared && view === "scouting" && (
        <main className="app-main">
          <Suspense fallback={<p className="planner-loading">Loading Scouting…</p>}>
            <ScoutingView />
          </Suspense>
        </main>
      )}
      {!shared && view === "planner" && (
        <main className="app-main">
          <Suspense fallback={<p className="planner-loading">Loading the Planner…</p>}>
            <PlannerView />
          </Suspense>
        </main>
      )}
    </div>
  );
}
