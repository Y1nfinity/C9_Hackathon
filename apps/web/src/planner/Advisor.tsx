import type { SeriesGamePlan, SeriesPlan } from "@c9/model";
import type { LeagueBundle, TeamBundle } from "../data/bundles";
import { evidenceText } from "../lab/evidence";
import { useDraftStore } from "../store/draftStore";
import { advisorOptions, contestedInGame } from "./readouts";
import { Champ, Ev } from "./common";

// The four side and pick-order choices, one row each: click a row to choose it. No score and no
// "recommended": the coach weighs them. "No games" means the team never played that way in the
// window, not 0%.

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
      <ul className="advisor-options">
        {options.map((o) => {
          const chosen = game.side === o.side && game.drafter === o.order;
          const head = (
            <span className="advisor-head">
              <span className={`side-dot side-${o.side}`} />
              <b>
                {SIDE[o.side]}, {ORDER[o.order]}
              </b>
              {chosen && <span className="advisor-chosen-mark">chosen</span>}
            </span>
          );
          const facts = (
            <span className="advisor-facts">
              <span>
                <span className="muted">We won </span>
                <Ev e={o.ours} />
              </span>
              <span>
                <span className="muted">They won, the other way </span>
                <Ev e={o.theirs} />
              </span>
              <span>
                <span className="muted">League, {SIDE[o.side].toLowerCase()} side </span>
                <Ev e={o.leagueSide} empty="no data" />
              </span>
              <span>
                <span className="muted">League, picking {ORDER[o.order]} </span>
                <Ev e={o.leagueOrder} empty="no data" />
              </span>
            </span>
          );
          return (
            <li key={`${o.side}-${o.order}`} className={chosen ? "advisor-chosen" : undefined}>
              {readOnly || started ? (
                <div className="advisor-option">
                  {head}
                  {facts}
                </div>
              ) : (
                <button
                  type="button"
                  className="advisor-option"
                  aria-pressed={chosen}
                  title={chosen ? "This game's side and pick order" : "Choose this side and pick order"}
                  onClick={() => updateGame(plan.id, game.gameNumber, { side: o.side, drafter: o.order })}
                >
                  {head}
                  {facts}
                </button>
              )}
            </li>
          );
        })}
      </ul>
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
      <p className="panel-hint">Side results swing a lot by event and patch. Windows: {windows.join("; ") || "loading"}.</p>
    </section>
  );
}
