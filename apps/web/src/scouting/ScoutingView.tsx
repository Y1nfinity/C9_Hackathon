import type { EvidenceRef, Side } from "@c9/model";
import { useMemo, useState } from "react";
import { addFromOutside, createContainer, type TokenInput } from "../lab/labActions";
import { FirstUseHint } from "../FirstUseHint";
import { labEditor, useNav } from "../nav";
import { Champ, Ev, TeamSelect, teamName, useIndex, useLeagueOf, useTeam } from "../planner/common";
import { useDraftStore } from "../store/draftStore";
import { type ScoutedBan, scoutingReport } from "./report";

// A scouting report on one team: how they draft, who plays what, what they ban and what gets
// banned against them, the pairs they lean on. Any champion goes into the Lab in one click.

const SIDE: Record<Side, string> = { blue: "Blue side", red: "Red side" };
const BANS_SHOWN = 8;
const FIRST_ROTATION_SHOWN = 6;
/** Comfort picks per player in a "comfort picks" container. */
const PER_PLAYER_IN_CONTAINER = 3;

const short = (e: EvidenceRef) => `${e.k ?? Math.round(e.value * e.n)}/${e.n}`;

export function ScoutingView() {
  const index = useIndex();
  const navTeam = useNav((s) => s.scoutTeamId);
  const plans = useDraftStore((s) => s.seriesPlans);
  const selectedSeries = useDraftStore((s) => s.selectedSeriesId);
  const opponent = selectedSeries ? plans[selectedSeries]?.opponentTeamId : undefined;
  const teamId = navTeam || opponent || index?.teams.find((t) => t.league === "LCS")?.teamId || index?.teams[0]?.teamId || "";
  const team = useTeam(teamId || undefined);
  const league = useLeagueOf(team);
  const report = useMemo(() => (team ? scoutingReport(team, league) : null), [team, league]);
  const [added, setAdded] = useState<{ what: string; ids: string[] } | null>(null);

  const toLab = (items: TokenInput[], what: string) => {
    const editor = labEditor();
    if (!editor || items.length === 0) return;
    editor.markHistoryStoppingPoint("scouting: add to Lab");
    const ids = addFromOutside(editor, items);
    setAdded((last) => ({ what, ids: [...(last?.ids ?? []), ...ids] }));
  };

  const comfortContainer = () => {
    const editor = labEditor();
    if (!editor || !report) return;
    const rows = report.players.map((p) =>
      p.comfort.slice(0, PER_PLAYER_IN_CONTAINER).map((c): TokenInput => ({ champion: c.champion, by: "them", as: "maybe", role: p.role, notes: [p.name] })),
    );
    const bounds = editor.getCurrentPageBounds();
    editor.markHistoryStoppingPoint("scouting: comfort picks");
    const shape = createContainer(
      editor,
      {
        settings: { name: `${report.name}: comfort picks`, note: `Each player's ${PER_PLAYER_IN_CONTAINER} most-played champions, patches ${report.window.label}.`, teams: { them: report.teamId } },
        rows,
      },
      { x: bounds ? bounds.maxX + 200 : 0, y: bounds ? bounds.y : 0 },
    );
    if (shape) useNav.getState().showInLab(String(shape.meta.containerId));
  };

  return (
    <div className="scouting">
      <header className="scouting-head">
        <div className="scouting-title">
          <h1>{report?.name ?? teamName(index, teamId)}</h1>
          {report && (
            <p className="panel-hint">
              {report.league}, patches {report.window.label}, {report.window.games} games. Record <Ev e={report.record} />.
            </p>
          )}
        </div>
        <div className="scouting-pick">
          <TeamSelect label="Scout a team" value={teamId} onChange={(id) => useNav.getState().scout(id)} />
          {report && (
            <button type="button" className="panel-button" onClick={comfortContainer} title="A Lab container with each player's most-played champions as 'them, maybe'">
              Comfort picks to a Lab container
            </button>
          )}
        </div>
      </header>
      <FirstUseHint id="scouting" />
      {added && (
        <p className="scouting-added" role="status">
          Added {added.what} to the Lab{added.ids.length > 1 ? ` (${added.ids.length} from here so far)` : ""}, to the right of your board.{" "}
          <button type="button" className="link" onClick={() => useNav.getState().showShapesInLab(added.ids)}>
            Show in the Lab
          </button>
        </p>
      )}

      {team === undefined ? (
        <p className="panel-hint">Loading…</p>
      ) : !report ? (
        <p className="no-data">No stats for this team.</p>
      ) : (
        <div className="scouting-grid">
          <section className="card" aria-labelledby="sc-draft">
            <h2 id="sc-draft" className="card-title">
              How they draft
            </h2>
            <p className="panel-hint">Their record with each map side and pick order. An empty cell means they never drafted that way in this window.</p>
            <table className="stats">
              <thead>
                <tr>
                  <th />
                  <td>Picking first</td>
                  <td>Picking second</td>
                </tr>
              </thead>
              <tbody>
                {(["blue", "red"] as const).map((side) => (
                  <tr key={side}>
                    <th>
                      <span className={`side-dot side-${side}`} />
                      {SIDE[side]}
                    </th>
                    {(["first", "second"] as const).map((order) => (
                      <td key={order}>
                        <Ev e={report.bySideAndOrder.find((c) => c.side === side && c.order === order)?.record} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="list-title">First rotation (steps 7-12)</p>
            {(["first", "second"] as const).map((order) => (
              <div key={order} className="names">
                <span className="names-label">Picking {order}:</span>
                {report.firstRotation[order].length === 0 ? (
                  <span className="no-data">no games</span>
                ) : (
                  report.firstRotation[order].slice(0, FIRST_ROTATION_SHOWN).map((c) => (
                    <ChampChip
                      key={c.champion}
                      champion={c.champion}
                      count={short(c.rate)}
                      low={c.rate.lowEvidence}
                      title={`${c.champion}: in ${short(c.rate)} of their first rotations when picking ${order}. Add to the Lab`}
                      onAdd={() => toLab([{ champion: c.champion, by: "them", as: "pick" }], c.champion)}
                    />
                  ))
                )}
              </div>
            ))}
          </section>

          <section className="card" aria-labelledby="sc-notes">
            <h2 id="sc-notes" className="card-title">
              Notes
            </h2>
            <Notes teamId={report.teamId} />
            {report.pairs.length > 0 && (
              <>
                <p className="list-title">Pairs they lean on (same team, {report.pairs[0]?.together.n} games)</p>
                <ul className="plain scouting-pairs">
                  {report.pairs.map((p) => (
                    <li key={`${p.a}-${p.b}`}>
                      <Champ name={p.a} size={22} /> <Champ name={p.b} size={22} /> {p.a} and {p.b}{" "}
                      <span className={p.together.lowEvidence ? "low-evidence" : "muted"}>{short(p.together)}</span>{" "}
                      <button type="button" className="link" onClick={() => toLab([{ champion: p.a, by: "them" }, { champion: p.b, by: "them" }], `${p.a} and ${p.b}`)}>
                        add both
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>

          <section className="card scouting-wide" aria-labelledby="sc-players">
            <h2 id="sc-players" className="card-title">
              Players
            </h2>
            <p className="panel-hint">Most-played champions first; the number is games played. Click one to add it to the Lab as theirs, with the player's role.</p>
            <div className="scouting-players">
              {report.players.map((p) => (
                <div key={p.playerId} className="scouting-player">
                  <span className="budget-player">
                    <b>{p.name}</b>
                    <span className="muted">
                      <span className="role">{p.role}</span>, {p.games} games
                    </span>
                  </span>
                  <span className="budget-cell">
                    {p.comfort.length === 0 ? (
                      <span className="no-data">no games</span>
                    ) : (
                      p.comfort.map((c) => (
                        <ChampChip
                          key={c.champion}
                          champion={c.champion}
                          count={String(c.games)}
                          low={c.games < 5}
                          title={`${c.champion}: ${c.games} game${c.games === 1 ? "" : "s"}, last on ${c.lastPatch}. Add to the Lab`}
                          onAdd={() => toLab([{ champion: c.champion, by: "them", role: p.role, notes: [p.name] }], `${c.champion} (${p.name})`)}
                        />
                      ))
                    )}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <BanCard id="sc-bans" title="What they ban" hint="Share of their games on that side. Marked when it's 1.5 times the league's ban rate or more, on 3+ bans." bans={report.bans.by} toLab={toLab} />
          <BanCard id="sc-against" title="What gets banned against them" hint="What opponents take away from them, by the side they were on." bans={report.bans.against} toLab={toLab} />
        </div>
      )}
    </div>
  );
}

function ChampChip({ champion, count, low, title, onAdd }: { champion: string; count: string; low?: boolean; title: string; onAdd: () => void }) {
  return (
    <button type="button" className="budget-champ scouting-champ" title={title} aria-label={title} onClick={onAdd}>
      <Champ name={champion} size={28} />
      <small className={low ? "low-evidence" : undefined}>{count}</small>
    </button>
  );
}

function BanCard({ id, title, hint, bans, toLab }: { id: string; title: string; hint: string; bans: Record<Side, ScoutedBan[]>; toLab: (items: TokenInput[], what: string) => void }) {
  return (
    <section className="card" aria-labelledby={id}>
      <h2 id={id} className="card-title">
        {title}
      </h2>
      <p className="panel-hint">{hint}</p>
      <div className="scouting-bans">
        {(["blue", "red"] as const).map((side) => (
          <div key={side}>
            <p className="list-title">
              <span className={`side-dot side-${side}`} />
              {SIDE[side]}
              {bans[side][0] ? `, ${bans[side][0].rate.n} games` : ""}
            </p>
            {bans[side].length === 0 ? (
              <p className="no-data">no games</p>
            ) : (
              <ul className="plain scouting-ban-list">
                {bans[side].slice(0, BANS_SHOWN).map((b) => (
                  <li key={b.champion}>
                    <button type="button" className="link-row" title={`Add ${b.champion} to the Lab as a ban`} onClick={() => toLab([{ champion: b.champion, as: "ban" }], `${b.champion} (ban)`)}>
                      <Champ name={b.champion} size={22} /> {b.champion}
                    </button>
                    <span className={b.rate.lowEvidence ? "low-evidence" : undefined}>{Math.round(b.rate.value * 100)}%</span>
                    <span className="muted" title={b.league ? `League ban rate, patches ${b.league.patchWindow}` : "Not banned in the league's window"}>
                      league {b.league ? `${Math.round(b.league.value * 100)}%` : "0%"}
                    </span>
                    {b.aboveLeague && <span className="scouting-above">well above</span>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

function Notes({ teamId }: { teamId: string }) {
  const note = useDraftStore((s) => s.scoutNotes[teamId] ?? "");
  const setScoutNote = useDraftStore((s) => s.setScoutNote);
  return (
    <textarea
      className="scouting-notes"
      aria-label="Scouting notes"
      placeholder="What you've seen: habits, tells, what to take away from them. Saved in this browser and shown in the Planner."
      value={note}
      onChange={(e) => setScoutNote(teamId, e.target.value)}
      rows={6}
    />
  );
}
