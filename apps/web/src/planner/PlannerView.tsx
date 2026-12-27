import { seriesState } from "@c9/engine";
import { LegalNote } from "../LegalNote";
import { useNav } from "../nav";
import { useDraftStore } from "../store/draftStore";
import { requestPersistence } from "../store/saveStatus";
import { teamName, useIndex } from "./common";
import { SeriesView } from "./SeriesView";

// The Planner: series plans (Fearless across games, side and pick order, each game's draft) and
// the playbooks promoted into them from the Lab. See docs/tasks/T05 and T06.

export const CLOUD9 = "47351";

export function PlannerView() {
  const plans = useDraftStore((s) => s.seriesPlans);
  const selected = useDraftStore((s) => s.selectedSeriesId);
  const selectSeries = useDraftStore((s) => s.selectSeries);
  const createSeries = useDraftStore((s) => s.createSeries);
  const index = useIndex();
  const plan = selected ? plans[selected] : undefined;
  const list = Object.values(plans);

  const newSeries = () => {
    requestPersistence();
    const ours = index?.teams.some((t) => t.teamId === CLOUD9) ? CLOUD9 : (index?.teams[0]?.teamId ?? "");
    createSeries({ name: "", ourTeamId: ours, opponentTeamId: "", format: "bo3", fearless: "full" });
  };

  return (
    <div className="planner">
      <aside className="planner-side" aria-label="Series">
        <h2 className="panel-title">Series</h2>
        {list.length === 0 && <p className="panel-hint">Set up a series: opponent, format and Fearless rules.</p>}
        <ul className="series-list">
          {list.map((p) => {
            const s = seriesState(p);
            return (
              <li key={p.id}>
                <button type="button" aria-current={p.id === selected} onClick={() => selectSeries(p.id)}>
                  <b>{p.name || `${teamName(index, p.ourTeamId)} vs ${p.opponentTeamId ? teamName(index, p.opponentTeamId) : "?"}`}</b>
                  <span>
                    {p.format.replace("bo", "Bo")}, {s.us}-{s.them}
                    {s.over ? ", finished" : ""}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <button type="button" className="panel-button" onClick={newSeries}>
          New series
        </button>
        <LegalNote />
      </aside>
      <section className="planner-main">
        {plan ? (
          <SeriesView key={plan.id} plan={plan} />
        ) : (
          <div className="planner-empty">
            <p>Choose a series, or start one.</p>
            <button type="button" className="panel-button" onClick={newSeries}>
              New series
            </button>
            <button type="button" className="link" onClick={() => useNav.getState().go("lab")}>
              Or sketch drafts in the Lab first
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
