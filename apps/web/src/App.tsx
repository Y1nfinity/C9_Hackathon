import { useState } from "react";
import { LabCanvas } from "./lab/LabCanvas";
import { PlannerView } from "./planner/PlannerView";

type View = "lab" | "planner";

export function App() {
  const [view, setView] = useState<View>("lab");

  return (
    <div className="app">
      <header className="app-header">
        <span className="app-title">DraftGraph</span>
        <nav className="app-nav" aria-label="Views">
          <button type="button" aria-pressed={view === "lab"} onClick={() => setView("lab")}>
            Lab
          </button>
          <button type="button" aria-pressed={view === "planner"} onClick={() => setView("planner")}>
            Planner
          </button>
        </nav>
      </header>
      <main className="app-main">{view === "lab" ? <LabCanvas /> : <PlannerView />}</main>
    </div>
  );
}
