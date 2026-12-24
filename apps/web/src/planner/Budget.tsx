import type { Lockouts, SeriesGamePlan, SeriesPlan } from "@c9/model";
import type { LeagueBundle, TeamBundle } from "../data/bundles";
import { type BudgetChampion, budgetFor, type PlayerBudget, usedInSeries } from "./readouts";
import { Champ } from "./common";

// What each player still has under Fearless. Tiers come from games played, never win rate: almost
// every pool entry has fewer than 5 games behind it.

const ROLE_ORDER = ["top", "jungle", "mid", "bot", "support"];
const TIERS = ["5+ games", "2-4 games", "Once, or common in the league"];

interface Props {
  plan: SeriesPlan;
  game: SeriesGamePlan;
  locks: Lockouts;
  ours: TeamBundle | null | undefined;
  theirs: TeamBundle | null | undefined;
  league: LeagueBundle | null;
}

export function Budget({ plan, game, locks, ours, theirs, league }: Props) {
  const used = usedInSeries(plan, game.gameNumber);
  return (
    <section className="card" aria-labelledby="budget-title">
      <h3 id="budget-title" className="card-title">
        Champion budget, game {game.gameNumber}
      </h3>
      <TeamBudget team={ours} label="Our team" players={ours ? budgetFor(ours, league, locks.us, used) : []} />
      <details className="budget-theirs">
        <summary>{theirs ? `${theirs.name}'s players` : "Their players"}</summary>
        <TeamBudget team={theirs} label="Opponent" players={theirs ? budgetFor(theirs, league, locks.them, used) : []} />
      </details>
    </section>
  );
}

function TeamBudget({ team, label, players }: { team: TeamBundle | null | undefined; label: string; players: PlayerBudget[] }) {
  if (team === undefined) return <p className="panel-hint">Loading {label.toLowerCase()}…</p>;
  if (team === null) return <p className="no-data">No stats for this team.</p>;
  const sorted = [...players].sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role));
  return (
    <div className="budget-table" role="table" aria-label={`${label} champion budget`}>
      <div className="budget-row budget-head" role="row">
        <span role="columnheader">Player</span>
        {TIERS.map((t) => (
          <span key={t} role="columnheader">
            {t}
          </span>
        ))}
        <span role="columnheader">Used</span>
      </div>
      {sorted.map((p) => (
        <div key={p.playerId} className="budget-row" role="row">
          <span role="cell" className="budget-player">
            <b>{p.name}</b>
            <span className="muted">
              <span className="role">{p.role}</span>, {p.games} games
            </span>
          </span>
          {p.tiers.map((tier, i) => (
            <span key={TIERS[i]} role="cell" className="budget-cell">
              {tier.length === 0 ? <span className="no-data">none</span> : tier.slice(0, i === 2 ? 8 : 12).map((c) => <BudgetChamp key={c.champion} c={c} />)}
            </span>
          ))}
          <span role="cell" className="budget-cell">
            {p.used.map((c) => (
              <BudgetChamp key={c.champion} c={c} />
            ))}
          </span>
        </div>
      ))}
      <p className="panel-hint">
        Patches {team.window.label}, {team.window.games} games. Numbers under icons are games played on the champion.
      </p>
    </div>
  );
}

function BudgetChamp({ c }: { c: BudgetChampion }) {
  const title = c.usedIn
    ? `${c.champion}: picked by ${c.usedIn.by === "us" ? "us" : "them"} in game ${c.usedIn.gameNumber}`
    : c.games > 0
      ? `${c.champion}: ${c.games} game${c.games === 1 ? "" : "s"}, last on ${c.lastPatch}`
      : `${c.champion}: not played by this player. Picked or banned in ${c.presence ? `${c.presence.k} of ${c.presence.n}` : "some"} league games (${c.presence?.patchWindow ?? ""})`;
  return (
    <span className={`budget-champ${c.usedIn ? " budget-used" : ""}`} title={title}>
      <Champ name={c.champion} size={28} dim={Boolean(c.usedIn)} />
      <small>{c.usedIn ? `G${c.usedIn.gameNumber}` : c.games > 0 ? c.games : c.presence ? `${c.presence.k}/${c.presence.n}` : "?"}</small>
    </span>
  );
}
