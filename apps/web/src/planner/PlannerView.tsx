import { seriesState } from "@c9/engine";
import { LegalNote } from "../LegalNote";
import { useRef, useState } from "react";
import { useNav } from "../nav";
import { useDraftStore } from "../store/draftStore";
import { isShare, readPack } from "../share/pack";
import { exportAll, importAll } from "./backup";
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
  const fileRef = useRef<HTMLInputElement>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const plan = selected ? plans[selected] : undefined;
  const list = Object.values(plans);

  const newSeries = () => {
    const ours = index?.teams.some((t) => t.teamId === CLOUD9) ? CLOUD9 : (index?.teams[0]?.teamId ?? "");
    createSeries({ name: "", ourTeamId: ours, opponentTeamId: "", format: "bo3", fearless: "full" });
  };

  return (
    <div className="planner">
      <aside className="planner-side" aria-label="Series">
        <h2 className="panel-title">Series</h2>
        {list.length === 0 && <p className="panel-hint">Plan a series: who you play, the format, and Fearless. Each game's draft then shapes the next.</p>}
        <ul className="series-list">
          {list.map((p) => {
            const s = seriesState(p);
            return (
              <li key={p.id}>
                <button type="button" aria-current={p.id === selected} onClick={() => selectSeries(p.id)}>
                  <b>{p.name || `${teamName(index, p.ourTeamId)} vs ${p.opponentTeamId ? teamName(index, p.opponentTeamId) : "?"}`}</b>
                  <span>
                    {p.format.toUpperCase()} · {s.us}-{s.them}
                    {s.over ? " · done" : ""}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <button type="button" className="panel-button" onClick={newSeries}>
          New series
        </button>
        <div className="panel-section">
          <p className="panel-hint">Everything you've made, Lab and Planner, in one file. It's your only backup: nothing leaves this browser otherwise.</p>
          <div className="panel-actions-inline">
            <button type="button" className="panel-button" onClick={exportAll}>
              Export
            </button>
            <button type="button" className="panel-button" onClick={() => fileRef.current?.click()}>
              Import
            </button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            aria-label="Import a DraftGraph file"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              if (!window.confirm("Importing replaces everything in the Lab and the Planner with the file's contents. Go ahead?")) return;
              try {
                const text = await file.text();
                // A share file opens read-only, like a share link; anything else is a full backup.
                const parsed: unknown = JSON.parse(text);
                if (isShare(parsed)) useNav.getState().openShared(readPack(parsed));
                else importAll(text);
                setImportError(null);
              } catch (err) {
                setImportError(err instanceof Error ? err.message : "That file couldn't be read.");
              }
            }}
          />
          {importError && <p className="field-note">{importError}</p>}
        </div>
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
