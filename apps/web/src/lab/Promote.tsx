import { maxGames, promotable, seriesState } from "@c9/engine";
import { useMemo, useState } from "react";
import { useNav } from "../nav";
import { useDraftStore } from "../store/draftStore";

// Promote: the selected containers become a playbook for one game of a series. Nothing is copied:
// the playbook points at the opening container and reads the arrows below it from the Lab.

const NEW = "new";
const CLOUD9 = "47351";

export function Promote({ ids }: { ids: string[] }) {
  const tokens = useDraftStore((s) => s.tokens);
  const containers = useDraftStore((s) => s.containers);
  const lines = useDraftStore((s) => s.lines);
  const plans = useDraftStore((s) => s.seriesPlans);
  const playbooks = useDraftStore((s) => s.playbooks);
  const [open, setOpen] = useState(false);
  const [seriesId, setSeriesId] = useState<string>(() => useDraftStore.getState().selectedSeriesId ?? Object.keys(plans)[0] ?? NEW);
  const [gameNumber, setGameNumber] = useState<number | null>(null);
  const [done, setDone] = useState<{ seriesId: string; gameNumber: number } | null>(null);

  const check = useMemo(() => promotable({ tokens, containers, lines }, ids), [tokens, containers, lines, ids]);
  const plan = seriesId === NEW ? undefined : plans[seriesId];
  const games = plan ? plan.games.map((g) => g.gameNumber) : [1, 2, 3];
  const game = gameNumber ?? (plan ? (seriesState(plan).nextGame ?? 1) : 1);
  const replacing = plan?.games.find((g) => g.gameNumber === game)?.playbookId;

  if (done) {
    return (
      <div className="panel-section promote">
        <p className="plain">Promoted to game {done.gameNumber}.</p>
        <div className="panel-actions-inline">
          <button type="button" className="panel-button" onClick={() => useNav.getState().openInPlanner(done.seriesId, done.gameNumber, true)}>
            Open in Planner
          </button>
          <button type="button" className="panel-button panel-button-quiet" onClick={() => setDone(null)}>
            Done
          </button>
        </div>
      </div>
    );
  }

  if (!open) {
    return (
      <div className="panel-section promote">
        <button type="button" className="panel-button panel-button-strong" onClick={() => setOpen(true)}>
          Promote to a playbook
        </button>
      </div>
    );
  }

  const promote = () => {
    if (!check.ok) return;
    const store = useDraftStore.getState();
    const root = containers[check.rootId];
    let id = seriesId;
    if (!plan) {
      const made = store.createSeries({ name: "", ourTeamId: root?.teams?.us ?? CLOUD9, opponentTeamId: root?.teams?.them ?? "", format: "bo3", fearless: "full" });
      id = made.id;
    }
    store.createPlaybook({ name: root?.name ?? "Playbook", seriesId: id, gameNumber: game, rootContainerId: check.rootId, mainLine: [check.rootId] });
    setOpen(false);
    setDone({ seriesId: id, gameNumber: game });
  };

  return (
    <div className="panel-section promote">
      <h3 className="list-title">Promote to a playbook</h3>
      {!check.ok ? (
        <ul className="plain">
          {check.problems.map((p) => (
            <li key={`${p.code}-${p.containerIds.join(",")}`} className="panel-warn">
              {p.message}
            </li>
          ))}
        </ul>
      ) : (
        <>
          <p className="panel-hint">
            {containers[check.rootId]?.name} becomes the opening position, with {check.containerIds.length - 1} {check.containerIds.length === 2 ? "container" : "containers"} that continue from it. Arrows you add later join the playbook too.
          </p>
          {check.notes.map((n) => (
            <p key={`${n.code}-${n.containerIds.join(",")}-${n.lineId ?? ""}`} className="panel-hint">
              {n.message}
            </p>
          ))}
          <div className="two-fields">
            <label className="field">
              <span>Series</span>
              <select
                value={seriesId}
                onChange={(e) => {
                  setSeriesId(e.target.value);
                  setGameNumber(null);
                }}
              >
                {Object.values(plans).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name || `Series ${p.format.toUpperCase()}`}
                  </option>
                ))}
                <option value={NEW}>New series (Bo3)</option>
              </select>
            </label>
            <label className="field">
              <span>Game</span>
              <select value={game} onChange={(e) => setGameNumber(Number(e.target.value))}>
                {(plan ? games : Array.from({ length: maxGames("bo3") }, (_, i) => i + 1)).map((n) => (
                  <option key={n} value={n}>
                    Game {n}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {replacing && <p className="panel-warn">Game {game} already has the playbook "{playbooks[replacing]?.name}". Promoting replaces it.</p>}
        </>
      )}
      <div className="panel-actions-inline">
        <button type="button" className="panel-button panel-button-strong" disabled={!check.ok} onClick={promote}>
          Promote
        </button>
        <button type="button" className="panel-button panel-button-quiet" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </div>
  );
}
