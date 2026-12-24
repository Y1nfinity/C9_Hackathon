import type { SeriesGamePlan, SeriesPlan } from "@c9/model";
import type { LeagueBundle, TeamBundle } from "../data/bundles";
import { evidenceText } from "../lab/evidence";
import { useDraftStore } from "../store/draftStore";
import { advisorOptions, contestedInGame } from "./readouts";
import { Champ, Ev } from "./common";

// The four side and pick-order choices side by side. No score and no "recommended": the coach
// weighs them. Empty cells mean the team never played that way in the window, not 0%.

const SIDE = { blue: "Blue", red: "Red" } as const;
const ORDER = { first: "first", second: "second" } as const;

interface Props {
  plan: SeriesPlan;
  game: SeriesGamePlan;
  ours: TeamBundle | null | undefined;
  theirs: TeamBundle | null | undefined;
  league: LeagueBundle | null;
  /** In a shared view: no "choose" buttons. */
  readOnly?: boolean;
}

export function Advisor({ plan, game, ours, theirs, league, readOnly = false }: Props) {
  const updateGame = useDraftStore((s) => s.updateGame);
  const options = advisorOptions(ours ?? null, theirs ?? null, league);
  const started = (game.result?.actions.length ?? 0) > 0;
  const contested = league ? contestedInGame(league, game.gameNumber) : [];
  const windows = [ours && `${ours.name} ${ours.window.label}`, theirs && `${theirs.name} ${theirs.window.label}`, league && `${league.league} ${league.window.label}`].filter(Boolean);

  return (
    <section className="card" aria-labelledby="advisor-title">
      <h3 id="advisor-title" className="card-title">
        Side and pick order
      </h3>
      {!plan.opponentTeamId && <p className="panel-hint">Choose an opponent to see their side.</p>}
      <table className="stats advisor">
        <thead>
          <tr>
            <th>Side, pick order</th>
            <td>Our record</td>
            <td>Their record, the other way round</td>
            <td>League, this side</td>
            <td>League, this pick order</td>
          </tr>
        </thead>
        <tbody>
          {options.map((o) => {
            const chosen = game.side === o.side && game.drafter === o.order;
            return (
              <tr key={`${o.side}-${o.order}`} className={chosen ? "advisor-chosen" : undefined}>
                <th>
                  <span className={`side-dot side-${o.side}`} />
                  {SIDE[o.side]}, {ORDER[o.order]}
                  {readOnly ? (
                    chosen && <span className="advisor-use muted">chosen</span>
                  ) : !started && (
                    <button type="button" className="link advisor-use" aria-pressed={chosen} onClick={() => updateGame(plan.id, game.gameNumber, { side: o.side, drafter: o.order })}>
                      {chosen ? "chosen" : "choose"}
                    </button>
                  )}
                </th>
                <td>
                  <Ev e={o.ours} />
                </td>
                <td>
                  <Ev e={o.theirs} />
                </td>
                <td>
                  <Ev e={o.leagueSide} empty="no data" />
                </td>
                <td>
                  <Ev e={o.leagueOrder} empty="no data" />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {theirs && (
        <div className="advisor-rotation">
          <p className="list-title">What they took in the first rotation</p>
          {(["first", "second"] as const).map((order) => {
            const o = options.find((x) => x.order !== order); // when we pick `x.order`, they pick the other
            const list = o?.theirFirstRotation ?? [];
            return (
              <div key={order} className="names">
                <span className="names-label">Picking {order}:</span>
                {list.length === 0 ? (
                  <span className="no-data">no games</span>
                ) : (
                  list.map((c) => (
                    <span key={c.champion} className="chip chip-champ" title={`${c.champion}: ${evidenceText(c.rate)} of their first-rotation drafts`}>
                      <Champ name={c.champion} size={20} /> {c.champion} <span className={c.rate.lowEvidence ? "low-evidence" : "muted"}>{c.rate.k}/{c.rate.n}</span>
                    </span>
                  ))
                )}
              </div>
            );
          })}
        </div>
      )}
      {league && (
        <div>
          <p className="list-title">
            Most picked or banned in game {game.gameNumber >= 3 ? "3 and later" : game.gameNumber} of a series, {league.league}
          </p>
          {contested.length === 0 ? (
            <p className="no-data">Not in the data.</p>
          ) : (
            <div className="names">
              {contested.map((c) => (
                <span key={c.champion} className="chip chip-champ" title={`${c.champion}: present in ${evidenceText(c.presence)} games`}>
                  <Champ name={c.champion} size={20} /> {c.champion} <span className="muted">{c.presence.k}/{c.presence.n}</span>
                </span>
              ))}
            </div>
          )}
        </div>
      )}
      <p className="panel-hint">Side results swing a lot by event and patch. Read these as what happened, not what will. Windows: {windows.join(" · ") || "loading"}.</p>
    </section>
  );
}
