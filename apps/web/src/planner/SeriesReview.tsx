import { branchesOf, DRAFT_ORDER, type GameReview, type MoveOutcome, reviewGame, seriesLockouts, seriesState, slotLabel } from "@c9/engine";
import type { Branch, DraftAction, SeriesGamePlan, SeriesPlan } from "@c9/model";
import { type ReactElement, useMemo, useState } from "react";
import { FirstUseHint } from "../FirstUseHint";
import { useDraftStore } from "../store/draftStore";
import { Champ, teamName, useIndex } from "./common";

// After a series: each game's draft against its playbook. Which line held, where it broke and on
// which action, what became of each planned move, the coach's grade and notes. Notes can go to
// the opponent's scouting note for the next meeting.

interface Reviewed {
  game: SeriesGamePlan;
  /** Which playbook the review read: the copy frozen when the game was drafted live, or the playbook as it is now. */
  source: "live" | "playbook" | "none";
  playbookName?: string;
  branches: Branch[];
  names: Record<string, string>;
  mainLine: string[];
  review?: GameReview;
}

const OUTCOME_ORDER: MoveOutcome[] = ["happened", "blocked", "never came up"];
const gradeText = (g: number) => `${g}/${100 - g}`;

function actionText(a: DraftAction | undefined, ourDrafter: string | undefined): string {
  if (!a) return "from the start";
  const who = a.drafter === ourDrafter ? "we" : "they";
  return `at ${slotLabel(a.step)}: ${who} ${a.type === "ban" ? "banned" : "picked"} ${a.champion ?? "nothing"}`;
}

/** The whole series, or with `onlyGame` just that game's card (the game page's Review step). */
export function SeriesReview({ plan, onlyGame }: { plan: SeriesPlan; onlyGame?: number }) {
  const playbooks = useDraftStore((s) => s.playbooks);
  const tokens = useDraftStore((s) => s.tokens);
  const containers = useDraftStore((s) => s.containers);
  const lines = useDraftStore((s) => s.lines);
  const index = useIndex();
  const state = seriesState(plan);

  const reviewed = useMemo<Reviewed[]>(
    () =>
      plan.games
        .filter((g) => g.result && g.result.actions.length > 0)
        .map((game): Reviewed => {
          const playbook = game.playbookId ? playbooks[game.playbookId] : undefined;
          const result = { ...game.result!, lockedOut: seriesLockouts(plan, game.gameNumber).lockedOut };
          const copy = game.live ?? game.played;
          if (copy) {
            const mainLine = playbooks[copy.playbookId]?.mainLine ?? [];
            return { game, source: "live", playbookName: playbooks[copy.playbookId]?.name, branches: copy.branches, names: copy.names, mainLine, review: reviewGame(copy.branches, result, mainLine) };
          }
          if (playbook) {
            const branches = branchesOf({ tokens, containers, lines }, playbook);
            const names = Object.fromEntries(branches.map((b) => [b.id, containers[b.id]?.name ?? "Untitled"]));
            return { game, source: "playbook", playbookName: playbook.name, branches, names, mainLine: playbook.mainLine, review: reviewGame(branches, result, playbook.mainLine) };
          }
          return { game, source: "none", branches: [], names: {}, mainLine: [] };
        }),
    [plan, playbooks, tokens, containers, lines],
  );

  if (reviewed.length === 0) return <p className="no-data review-empty">No drafts entered yet.</p>;
  if (onlyGame !== undefined) {
    const one = reviewed.find((r) => r.game.gameNumber === onlyGame);
    return one ? <GameCard plan={plan} r={one} /> : <p className="no-data review-empty">This game's draft isn't entered yet. Play it live or enter it in Live draft first.</p>;
  }

  const withBook = reviewed.filter((r) => r.review);
  const held = withBook.filter((r) => r.review?.mainLine.held).length;
  const grades = reviewed.filter((r) => r.game.review?.grade !== undefined);

  return (
    <div className="review">
      <FirstUseHint id="review" />
      <section className="card review-summary" aria-labelledby="review-summary">
        <h2 id="review-summary" className="card-title">
          {state.over ? "Series review" : "Review so far"}{" "}
          <span className="muted">
            {teamName(index, plan.ourTeamId)} {state.us}-{state.them} {plan.opponentTeamId ? teamName(index, plan.opponentTeamId) : ""}
          </span>
        </h2>
        {withBook.length === 0 && grades.length === 0 ? (
          <p className="panel-hint">No game here was drafted with a game plan or graded yet, so there's nothing to add up. Grade a draft below, or give the next game a game plan.</p>
        ) : (
          <div className="review-stats">
            {withBook.length > 0 && (
              <div>
                <b>
                  {held} of {withBook.length}
                </b>
                <span>games stayed on the main line</span>
              </div>
            )}
            {grades.length > 0 && (
              <div>
                <b>{grades.map((r) => r.game.review?.grade).join(", ")}</b>
                <span>your draft grades, by game</span>
              </div>
            )}
          </div>
        )}
        <table className="stats review-table">
          <thead>
            <tr>
              <th>Game</th>
              <td>Result</td>
              {withBook.length > 0 && (
                <>
                  <td>Game plan</td>
                  <td>Main line</td>
                  <td>Ended at</td>
                </>
              )}
              <td>Grade</td>
            </tr>
          </thead>
          <tbody>
            {reviewed.map((r) => (
              <tr key={r.game.gameNumber}>
                <th>
                  <a href={`#review-game-${r.game.gameNumber}`}>Game {r.game.gameNumber}</a>
                </th>
                <td>{r.game.outcome ? <span className={`outcome outcome-${r.game.outcome}`}>{r.game.outcome === "win" ? "W" : "L"}</span> : <span className="muted">–</span>}</td>
                {withBook.length > 0 && <td>{r.playbookName ?? <span className="muted">none</span>}</td>}
                {withBook.length > 0 && (
                <td>
                  {!r.review ? (
                    <span className="muted">–</span>
                  ) : r.mainLine.length === 0 ? (
                    <span className="muted">not set</span>
                  ) : (
                    <span className={r.review.mainLine.held ? "review-held" : "review-broke"}>
                      {r.review.mainLine.reached.length} of {r.mainLine.length}
                    </span>
                  )}
                </td>
                )}
                {withBook.length > 0 && <td>{r.review ? r.review.offPlan ? <span className="review-broke">off plan</span> : r.review.deepest.map((b) => r.names[b.id]).join(" / ") : <span className="muted">–</span>}</td>}
                <td>{r.game.review?.grade !== undefined ? gradeText(r.game.review.grade) : <span className="muted">–</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      {reviewed.map((r) => (
        <GameCard key={r.game.gameNumber} plan={plan} r={r} />
      ))}
    </div>
  );
}

function GameCard({ plan, r }: { plan: SeriesPlan; r: Reviewed }) {
  const { game, review } = r;
  const setReview = useDraftStore((s) => s.setReview);
  const setScoutNote = useDraftStore((s) => s.setScoutNote);
  const scoutNote = useDraftStore((s) => (plan.opponentTeamId ? s.scoutNotes[plan.opponentTeamId] : undefined));
  const [copied, setCopied] = useState(false);
  const grade = game.review?.grade;
  const notes = game.review?.notes ?? "";

  const carryForward = () => {
    if (!plan.opponentTeamId || !notes.trim()) return;
    const line = `Game ${game.gameNumber}${plan.name ? ` (${plan.name})` : ""}: ${notes.trim()}`;
    setScoutNote(plan.opponentTeamId, scoutNote ? `${scoutNote}\n${line}` : line);
    setCopied(true);
  };

  return (
    <section className="card review-game" id={`review-game-${game.gameNumber}`} aria-labelledby={`review-g${game.gameNumber}`}>
      <h2 id={`review-g${game.gameNumber}`} className="card-title">
        Game {game.gameNumber}
        {game.outcome && <span className={`outcome outcome-${game.outcome}`}>{game.outcome === "win" ? "W" : "L"}</span>}
        <span className="muted review-source">
          {r.source === "live" ? `Against "${r.playbookName ?? "the game plan"}" as frozen when the draft started` : r.source === "playbook" ? `Against "${r.playbookName}" as it is now (not drafted live)` : "No game plan for this game"}
        </span>
      </h2>
      <Strip game={game} />
      <div className="review-cols">
        <div>
          {review ? (
            <>
              <p className="list-title">The game plan, and the path the draft took</p>
              <Tree branches={r.branches} names={r.names} review={review} mainLine={r.mainLine} ourDrafter={game.result?.ourDrafter} />
              {review.breaks.length > 0 && (
                <>
                  <p className="list-title">Where it broke</p>
                  <ul className="plain review-breaks">
                    {review.breaks.map((b) => (
                      <li key={b.branchId}>
                        <b>{r.names[b.branchId] ?? "Untitled"}</b> <span className="muted">{actionText(b.action, game.result?.ourDrafter)}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <Moves review={review} />
            </>
          ) : (
            <p className="no-data">No game plan for this game, so there's nothing to compare against.</p>
          )}
        </div>
        <div className="review-notes">
          <label className="field">
            <span>
              Your grade of the draft{" "}
              <b className="review-grade" aria-live="polite">
                {grade !== undefined ? `${gradeText(grade)} our way` : "not graded"}
              </b>
            </span>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={grade ?? 50}
              className={grade === undefined ? "review-ungraded" : undefined}
              aria-label={`Grade for game ${game.gameNumber}`}
              onChange={(e) => setReview(plan.id, game.gameNumber, { grade: Number(e.target.value) })}
            />
            <span className="review-scale">
              <span>theirs</span>
              <span>even</span>
              <span>ours</span>
            </span>
          </label>
          {grade !== undefined && (
            <button type="button" className="link" onClick={() => setReview(plan.id, game.gameNumber, { grade: null })}>
              Clear the grade
            </button>
          )}
          <label className="field">
            <span>Notes</span>
            <textarea
              rows={5}
              value={notes}
              placeholder="Notes on this draft"
              aria-label={`Notes for game ${game.gameNumber}`}
              onChange={(e) => {
                setCopied(false);
                setReview(plan.id, game.gameNumber, { notes: e.target.value });
              }}
            />
          </label>
          {plan.opponentTeamId && (
            <button type="button" className="panel-button" disabled={!notes.trim() || copied} onClick={carryForward}>
              {copied ? "Added to scouting notes" : "Add to scouting notes"}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

export function Strip({ game }: { game: SeriesGamePlan }) {
  const actions = game.result?.actions ?? [];
  return (
    <div className="live-strip review-strip" aria-label={`Game ${game.gameNumber} draft`}>
      {DRAFT_ORDER.map((s) => {
        const a = actions.find((x) => x.step === s.step);
        const party = s.drafter === game.drafter ? "us" : "them";
        const colour = party === "us" ? game.side : game.side === "blue" ? "red" : "blue";
        const gap = s.step === 7 || s.step === 13 || s.step === 17;
        return (
          <div key={s.step} className={`live-slot entry-${colour} entry-${party}${gap ? " live-gap" : ""}${s.type === "ban" ? " live-ban" : ""}`} title={`${slotLabel(s.step)}, ${party === "us" ? "ours" : "theirs"}`}>
            <span className="entry-label">{slotLabel(s.step).replace(" ban ", "")}</span>
            {a ? a.champion ? <Champ name={a.champion} size={28} /> : <span className="entry-skip">none</span> : <span className="entry-empty" />}
          </div>
        );
      })}
    </div>
  );
}

function Tree({ branches, names, review, mainLine, ourDrafter }: { branches: Branch[]; names: Record<string, string>; review: GameReview; mainLine: string[]; ourDrafter?: string }) {
  const reached = new Set(review.reached.map((b) => b.id));
  const deepest = new Set(review.deepest.map((b) => b.id));
  const broke = new Map(review.breaks.map((b) => [b.branchId, b.action]));
  const main = new Set(mainLine);
  const kids = (id: string | null) => branches.filter((b) => b.parentId === id);
  const render = (b: Branch, depth: number): ReactElement => {
    const state = reached.has(b.id) ? "reached" : broke.has(b.id) ? "broke" : "not-reached";
    const children = kids(b.id);
    return (
      <li key={b.id}>
        <span className={`review-node review-node-${state}${deepest.has(b.id) ? " review-deepest" : ""}`} style={{ marginLeft: depth * 18 }}>
          <span className="review-mark" aria-hidden>
            {state === "reached" ? "●" : state === "broke" ? "✕" : "○"}
          </span>
          {names[b.id] ?? "Untitled"}
          {main.has(b.id) && <span className="review-main">main line</span>}
          {deepest.has(b.id) && <span className="review-here">ended here</span>}
          {state === "broke" && <span className="muted"> broke {actionText(broke.get(b.id), ourDrafter)}</span>}
          {state === "not-reached" && <span className="muted"> not reached</span>}
        </span>
        {children.length > 0 && <ul className="plain">{children.map((c) => render(c, depth + 1))}</ul>}
      </li>
    );
  };
  return <ul className="plain review-tree">{kids(null).map((b) => render(b, 0))}</ul>;
}

function Moves({ review }: { review: GameReview }) {
  if (review.moves.length === 0) return null;
  return (
    <>
      <p className="list-title">Planned moves on that path</p>
      <div className="review-moves">
        {OUTCOME_ORDER.map((o) => {
          const moves = review.moves.filter((m) => m.outcome === o);
          if (moves.length === 0) return null;
          return (
            <div key={o} className={`review-move-group review-move-${o.replace(/ /g, "-")}`}>
              <span className="review-move-label">
                {o} <b>{moves.length}</b>
              </span>
              <span className="review-move-champs">
                {moves.map((m) => (
                  <span key={`${m.branchId}-${m.token.by}-${m.token.champion}-${m.token.as}`} title={`${m.token.by === "us" ? "Our" : "Their"} ${m.token.as}${m.token.step ? ` at ${slotLabel(m.token.step)}` : ""}: ${m.token.champion}`}>
                    <Champ name={m.token.champion} size={24} dim={o !== "happened"} />
                  </span>
                ))}
              </span>
            </div>
          );
        })}
      </div>
    </>
  );
}
