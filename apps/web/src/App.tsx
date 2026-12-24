import { lazy, Suspense } from "react";
import { FirstRun } from "./FirstRun";
import { LabCanvas } from "./lab/LabCanvas";
import { useNav } from "./nav";

// The Planner (with React Flow) loads the first time it's opened, so the Lab starts sooner.
const PlannerView = lazy(() => import("./planner/PlannerView").then((m) => ({ default: m.PlannerView })));
const ScoutingView = lazy(() => import("./scouting/ScoutingView").then((m) => ({ default: m.ScoutingView })));

export function App() {
  const view = useNav((s) => s.view);
  const go = useNav((s) => s.go);

  return (
    <div className="app">
      <header className="app-header">
        <span className="app-title">DraftGraph</span>
        <nav className="app-nav" aria-label="Views">
          <button type="button" aria-pressed={view === "lab"} onClick={() => go("lab")}>
            Lab
          </button>
          <button type="button" aria-pressed={view === "planner"} onClick={() => go("planner")}>
            Planner
          </button>
          <button type="button" aria-pressed={view === "scouting"} onClick={() => go("scouting")}>
            Scouting
          </button>
        </nav>
      </header>
      {/* The Lab stays mounted so its canvas, sync and undo history survive a visit to the Planner. */}
      <main className="app-main" hidden={view !== "lab"}>
        <LabCanvas />
      </main>
      <FirstRun />
      {view === "scouting" && (
        <main className="app-main">
          <Suspense fallback={<p className="planner-loading">Loading Scouting…</p>}>
            <ScoutingView />
          </Suspense>
        </main>
      )}
      {view === "planner" && (
        <main className="app-main">
          <Suspense fallback={<p className="planner-loading">Loading the Planner…</p>}>
            <PlannerView />
          </Suspense>
        </main>
      )}
    </div>
  );
}
