import type { Pressure, PressureReason } from "@c9/engine";
import { Champ } from "../planner/common";

// The pressure list: open champions where the next move matters most, each with its reasons in
// words and the counts behind them. Ordered by how many reasons apply; nothing here is advice.

const team = (side: "us" | "them") => (side === "us" ? "us" : "them");
const whose = (side: "us" | "them") => (side === "us" ? "our" : "their");
const games = (n: number) => `${n} ${n === 1 ? "game" : "games"}`;
const list = (xs: readonly string[]) => (xs.length <= 2 ? xs.join(" and ") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);

export function reasonText(r: PressureReason, nameOf: (branchId: string) => string = (id) => id): string {
  switch (r.kind) {
    case "plan": {
      const parts = [];
      if (r.breaks.length > 0) parts.push(`breaks ${list(r.breaks.map(nameOf))}`);
      if (r.blocks.length > 0) parts.push(`rules out a planned move in ${list(r.blocks.map(nameOf))}`);
      return `If they take it next: ${parts.join("; ")} (${r.breaks.length + r.blocks.length} of ${r.of} positions)`;
    }
    case "player":
      return `${whose(r.side)} ${r.role} ${r.player}: ${games(r.games)} on it`;
    case "pair":
      return `pairs with ${whose(r.side)} ${r.with}: ${r.together} of ${r.source === "league" ? `${r.games} league` : `${whose(r.source)} ${r.games}`} games`;
    case "scarce":
      return `${r.left === 1 ? "the last" : `1 of ${r.left}`} ${r.label} left for ${team(r.side)}`;
    case "flex":
      return `flex for ${r.sides.length === 2 ? "both teams" : team(r.sides[0] ?? "us")}: ${list(r.roles)}`;
    case "spend":
      return `spends ${r.player}'s ${r.games}-game pick, ${games(r.gamesAfter)} may follow`;
  }
}

interface Props {
  pressures: readonly Pressure[];
  source: string;
  nameOf?: (branchId: string) => string;
  /** Preview a move with this champion (live draft). */
  onTry?: (champion: string) => void;
  compact?: boolean;
}

export function PressureList({ pressures, source, nameOf, onTry, compact = false }: Props) {
  return (
    <div className={`pressure${compact ? " pressure-compact" : ""}`}>
      <p className="list-title" title={`Sorted by how many reasons apply, then how much of the plan rides on it, then league presence. Counts from ${source}.`}>
        Pressure
      </p>
      {pressures.length === 0 ? (
        <p className="no-data">No open champion has two reasons or more yet.</p>
      ) : (
        <ul className="pressure-list">
          {pressures.map((p) => {
            const only = p.openFor.us && !p.openFor.them ? "only we can pick it" : !p.openFor.us && p.openFor.them ? "only they can pick it" : null;
            const head = (
              <>
                <Champ name={p.champion} size={compact ? 22 : 24} />
                <b>{p.champion}</b>
                {only && <span className="muted"> {only}</span>}
              </>
            );
            return (
              <li key={p.champion}>
                {onTry ? (
                  <button type="button" className="pressure-name" title={`See what ${p.champion} would do next`} onClick={() => onTry(p.champion)}>
                    {head}
                  </button>
                ) : (
                  <span className="pressure-name">{head}</span>
                )}
                <ul className="pressure-reasons">
                  {p.reasons.map((r) => (
                    <li key={`${r.kind}-${"side" in r ? r.side : "sides" in r ? r.sides.join() : ""}`} className={r.kind === "plan" ? "pressure-plan" : undefined}>
                      {reasonText(r, nameOf)}
                    </li>
                  ))}
                </ul>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
