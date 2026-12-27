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

/** The one reason shown beside the icon: what the plan rides on first, then the strongest of the rest. */
export function shortTag(p: Pressure): string {
  const by = <K extends PressureReason["kind"]>(k: K) => p.reasons.filter((r): r is Extract<PressureReason, { kind: K }> => r.kind === k);
  const plan = by("plan")[0];
  if (plan) return plan.breaks.length > 0 ? `breaks ${plan.breaks.length} ${plan.breaks.length === 1 ? "line" : "lines"}` : "in the plan";
  const players = by("player");
  const [a, b] = players;
  if (a && b && a.role === b.role) return `both ${a.role}s`;
  if (by("pair")[0]) return `pair with ${by("pair")[0]?.with}`;
  const scarce = by("scarce")[0];
  if (scarce) return scarce.left === 1 ? `last ${scarce.label.toLowerCase()}` : `${scarce.left} ${scarce.label.toLowerCase()} left`;
  if (a) return `${whose(a.side)} ${a.role}`;
  if (by("flex")[0]) return "flex";
  return "Fearless cost";
}

interface Props {
  pressures: readonly Pressure[];
  source: string;
  nameOf?: (branchId: string) => string;
  /** Preview a move with this champion (live draft); its reasons then show in the preview. */
  onTry?: (champion: string) => void;
}

export function PressureList({ pressures, source, nameOf, onTry }: Props) {
  return (
    <div className="pressure">
      <p className="list-title" title={`Open champions where the next move matters most. Sorted by what the plan rides on, then how many kinds of reason apply, then league presence. Counts from ${source}.`}>
        Pressure
      </p>
      {pressures.length === 0 ? (
        <p className="no-data">Nothing stands out yet.</p>
      ) : (
        <ul className="pressure-row">
          {pressures.map((p) => {
            const more = p.reasons.length - 1;
            const label = (
              <>
                <Champ name={p.champion} size={28} />
                <span className="pressure-tag">
                  {shortTag(p)}
                  {more > 0 && <span className="muted"> +{more}</span>}
                </span>
              </>
            );
            const why = p.reasons.map((r) => reasonText(r, nameOf)).join("\n");
            return (
              <li key={p.champion}>
                {onTry ? (
                  <button type="button" className="pressure-chip" title={`${p.champion}\n${why}`} aria-label={`${p.champion}: ${shortTag(p)}. Preview it`} onClick={() => onTry(p.champion)}>
                    {label}
                  </button>
                ) : (
                  <details className="pressure-chip">
                    <summary title={p.champion} aria-label={`${p.champion}: ${shortTag(p)}. Show the reasons`}>{label}</summary>
                    <ul className="pressure-reasons">
                      {p.reasons.map((r) => (
                        <li key={`${r.kind}-${"side" in r ? r.side : "sides" in r ? r.sides.join() : ""}`}>{reasonText(r, nameOf)}</li>
                      ))}
                    </ul>
                  </details>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
