import { FirstRun } from "./FirstRun";
import { LabCanvas } from "./lab/LabCanvas";
import { useNav } from "./nav";
import { PlannerView } from "./planner/PlannerView";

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
        </nav>
      </header>
      {/* The Lab stays mounted so its canvas, sync and undo history survive a visit to the Planner. */}
      <main className="app-main" hidden={view !== "lab"}>
        <LabCanvas />
      </main>
      <FirstRun />
      {view === "planner" && (
        <main className="app-main">
          <PlannerView />
        </main>
      )}
    </div>
  );
}
