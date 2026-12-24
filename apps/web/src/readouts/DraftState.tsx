import { counterpicksLeft, type DraftSnapshot, enemyOptions, topTierOpen } from "@c9/engine";
import { Champ } from "../planner/common";
import type { DraftStateFacts } from "./stateFacts";

// Three counts on how a draft is going. Shown at the top of a container's reading and, compact,
// in live mode. Counts, not advice: what's left, not what to do about it.

const PHASE = { pick1: "phase 1", pick2: "phase 2" } as const;

export function DraftState({ snapshot, facts, compact = false }: { snapshot: DraftSnapshot; facts: DraftStateFacts; compact?: boolean }) {
  const top = topTierOpen(snapshot, facts.ranking, facts.key);
  const counters = counterpicksLeft(snapshot);
  const enemies = facts.roster ? enemyOptions(snapshot, facts.roster, facts.key) : undefined;
  const iconSize = compact ? 20 : 22;

  return (
    <div className={`draft-state${compact ? " draft-state-compact" : ""}`}>
      <div className="ds-row" title={facts.rankingSource}>
        <span className="ds-count">
          <b>{top.open.length}</b> of {facts.ranking.length}
        </span>
        <span className="ds-what">
          top-tier champions still open
          {top.ourPicksBeforeTheirs && top.ourPicksBeforeTheirs.count > 0 && (
            <span className="muted">
              {" "}
              · we pick {top.ourPicksBeforeTheirs.count === 1 ? "once" : `${top.ourPicksBeforeTheirs.count} times`} before their {top.ourPicksBeforeTheirs.theirNext}
            </span>
          )}
          <span className="ds-champs">
            {top.open.map((c) => (
              <Champ key={c} name={c} size={iconSize} />
            ))}
            {!compact &&
              top.gone.map((g) => (
                <span key={g.champion} title={`${g.champion}: ${g.why}`}>
                  <Champ name={g.champion} size={iconSize} dim />
                </span>
              ))}
          </span>
        </span>
      </div>

      <div className="ds-row" title="Their picks still to come after the pick named, from the draft order">
        <span className="ds-count">{counters ? <b>{counters.total}</b> : "–"}</span>
        <span className="ds-what">
          {!counters ? (
            <span className="muted">counterpicks left: set the pick order to count them</span>
          ) : counters.total === 0 ? (
            "no counterpicks left: they can't answer our picks"
          ) : (
            <>
              {counters.total === 1 ? "counterpick" : "counterpicks"} left after {counters.after?.done ? "our" : "our first pick,"} {counters.after?.label}
              <span className="muted">
                {" "}
                (
                {Object.entries(counters.byPhase)
                  .map(([phase, n]) => `${n} in ${PHASE[phase as keyof typeof PHASE]}`)
                  .join(", ")}
                )
              </span>
            </>
          )}
        </span>
      </div>

      <div className="ds-enemies" title={facts.rosterSource ?? ""}>
        {!enemies ? (
          <p className="muted ds-hint">Set the opponent to see what each of their players has left.</p>
        ) : (
          enemies.map((p) => (
            <div key={p.name} className="ds-enemy">
              <span className="ds-enemy-name">
                <b>{p.name}</b> <span className="role">{p.role}</span>
              </span>
              {p.picked ? (
                <span className="muted">
                  picked <Champ name={p.picked} size={iconSize} /> {p.picked}
                </span>
              ) : p.of === 0 ? (
                <span className="muted">no champion with 2+ games</span>
              ) : (
                <span className={`ds-left${p.left.length <= 1 ? " ds-thin" : ""}`}>
                  <b>{p.left.length}</b>
                  <span className="muted">/{p.of} left</span>
                  {p.left.map((c) => (
                    <Champ key={c} name={c} size={iconSize} />
                  ))}
                </span>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
