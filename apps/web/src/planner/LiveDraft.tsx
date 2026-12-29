import { applyAction, closestPositions, DRAFT_ORDER, type LivePlan, livePlan, maxGames, pressureChampions, seriesLockouts, setSketchAction, slotLabel, snapshotOfBoard, whatBroke } from "@c9/engine";
import { PressureList, reasonText } from "../readouts/PressureList";
import { pressureFacts, pressureSource } from "../readouts/pressureFacts";
import { sketchFromDraft } from "../lab/sketchFromDraft";
import { labEditor, useNav } from "../nav";
import { DraftState } from "../readouts/DraftState";
import { draftStateFacts } from "../readouts/stateFacts";
import type { Board, Branch, PlannedToken, SeriesGamePlan, SeriesPlan } from "@c9/model";
import { useEffect, useMemo, useRef, useState } from "react";
import type { LeagueBundle, TeamBundle } from "../data/bundles";
import { championKey } from "../data/champions";
import { useChampionNames } from "../lab/ChampionPicker";
import { triggerText } from "../lab/lineText";
import { useDraftStore } from "../store/draftStore";
import { Champ, useTeam } from "./common";
import { useDraftView } from "./draftView";
import { mapSideLabel } from "./sideLayout";
import { DraftViewToggle, SideBoard } from "./SideBoard";
import { matchChampions } from "./liveText";
import { budgetFor, usedInSeries } from "./readouts";

// Draft day: one screen, keyboard only. The coach types what happens; the screen says where the
// draft is in tonight's playbook. Moves go through the same game entry as the series view.

/** How many actions a "just broke" note stays up before folding into the list. */
const RECENT = 3;

interface Props {
  plan: SeriesPlan;
  game: SeriesGamePlan;
  ours: TeamBundle | null | undefined;
  league: LeagueBundle | null;
  onBack: () => void;
  /** Open the playbook tree, at a position when one is given. */
  onOpenPlaybook: (positionId?: string) => void;
}

const WHO = { us: "We", them: "They" } as const;

function plannedText(t: PlannedToken): string {
  const move = t.as === "maybe" ? "maybe" : t.as;
  return `${t.step ? `${slotLabel(t.step)}: ` : "Any time: "}${t.champion} (${move}${t.role ? `, ${t.role}` : ""})`;
}

export function LiveDraft({ plan, game, ours, league, onBack, onOpenPlaybook }: Props) {
  const playGame = useDraftStore((s) => s.playGame);
  const undoGame = useDraftStore((s) => s.undoGame);
  const updateGame = useDraftStore((s) => s.updateGame);
  const startLive = useDraftStore((s) => s.startLive);
  const endLive = useDraftStore((s) => s.endLive);
  const message = useDraftStore((s) => s.gameMessage);
  const names = useChampionNames();
  const inputRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [pick, setPick] = useState(0);
  /** A filled step being changed, or null for the next step. */
  const [editing, setEditing] = useState<number | null>(null);
  const view = useDraftView();
  /** By side, steps are labelled by map side as on a broadcast; in order, by pick order. */
  const stepLabel = (step: number) => (view === "side" && game.side && game.drafter ? mapSideLabel(step, game.side, game.drafter) : slotLabel(step));
  /** A filled slot opens for change; clicking it again cancels. Same in both views. */
  const onSlot = (step: number) => {
    setEditing((was) => (was === step ? null : step));
    setText("");
    inputRef.current?.focus();
  };
  const replaceGameStep = useDraftStore((s) => s.replaceGameStep);

  const locks = useMemo(() => seriesLockouts(plan, game.gameNumber).lockedOut, [plan, game.gameNumber]);
  const board = useMemo<Board>(
    () => ({ ...(game.result ?? { id: "live", ourSide: game.side ?? "blue", ourDrafter: game.drafter ?? "first", actions: [] }), lockedOut: locks }),
    [game.result, game.side, game.drafter, locks],
  );
  const actions = board.actions;
  const next = DRAFT_ORDER[actions.length];
  const ourTurn = next ? next.drafter === game.drafter : false;
  const branches = useMemo<Branch[]>(() => game.live?.branches ?? [], [game.live]);
  const nameOf = (id: string) => game.live?.names[id] ?? "Untitled";

  const live = useMemo(() => (branches.length > 0 ? livePlan(branches, board) : undefined), [branches, board]);
  const broke = useMemo(() => (branches.length > 0 ? whatBroke(branches, board) : []), [branches, board]);
  const closest = live?.offPlan ? closestPositions(branches, board) : [];
  const opponent = useTeam(plan.opponentTeamId);
  const stateFacts = useMemo(() => (league ? draftStateFacts(league, opponent, game.gameNumber) : undefined), [league, opponent, game.gameNumber]);
  const snapshot = useMemo(() => (stateFacts ? snapshotOfBoard(board, stateFacts.usualRole) : undefined), [board, stateFacts]);

  // Unavailable for the team on the clock: used this game, or a pick Fearless takes from them.
  const slot = editing ? DRAFT_ORDER[editing - 1] : next;
  const slotOurs = slot ? slot.drafter === game.drafter : false;
  const unavailable = useMemo(() => {
    const keys = new Set(actions.flatMap((a) => (a.champion && a.step !== editing ? [championKey(a.champion)] : [])));
    if (slot?.type === "pick") for (const c of locks[slotOurs ? "us" : "them"]) keys.add(championKey(c));
    return keys;
  }, [actions, slot, locks, slotOurs, editing]);
  const matches = matchChampions(text, names, unavailable);

  // Pressure: open champions where the next move matters most, with the reasons and their counts.
  const pressureContext = useMemo(
    () => (league ? { league, ours, theirs: opponent, fearless: plan.fearless, gamesAfter: Math.max(0, maxGames(plan.format) - game.gameNumber) } : undefined),
    [league, ours, opponent, plan.fearless, plan.format, game.gameNumber],
  );
  const facts = useMemo(() => (pressureContext ? pressureFacts(pressureContext) : undefined), [pressureContext]);
  const pressures = useMemo(
    () => (facts && snapshot ? pressureChampions(snapshot, facts, branches.length > 0 ? { branches, board } : undefined) : []),
    [facts, snapshot, branches, board],
  );

  // What if: the highlighted match, played into the slot on the clock (or the one being changed), without entering it.
  const candidate = text.trim() ? (matches[pick] ?? matches[0]) : undefined;
  const preview = useMemo(() => {
    if (!candidate || !slot) return undefined;
    const action = { step: slot.step, drafter: slot.drafter, type: slot.type, champion: candidate.name };
    const res = editing ? setSketchAction(board, action) : applyAction(board, action);
    if (!res.ok) return { champion: candidate.name, error: res.error.message };
    const after = branches.length > 0 ? livePlan(branches, res.board) : undefined;
    const then = facts && stateFacts ? pressureChampions(snapshotOfBoard(res.board, stateFacts.usualRole), facts, branches.length > 0 ? { branches, board: res.board } : undefined, 3) : [];
    return { champion: candidate.name, ...(live && after ? { diff: planDiff(live, after) } : {}), then: then.map((p) => p.champion) };
  }, [candidate, slot, editing, board, branches, live, facts, stateFacts]);

  useEffect(() => inputRef.current?.focus(), [actions.length]);

  const apply = (champion: string | null) => {
    const done = editing ? replaceGameStep(plan.id, game.gameNumber, editing, champion) : playGame(plan.id, game.gameNumber, champion);
    if (done) {
      setText("");
      setPick(0);
      setEditing(null);
    }
  };
  const tryChampion = (champion: string) => {
    setText(champion);
    setPick(0);
    inputRef.current?.focus();
  };
  const sketch = () => {
    const editor = labEditor();
    const id = editor ? sketchFromDraft(editor, plan, game, board) : undefined;
    if (id) useNav.getState().showInLab(id);
  };

  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      const m = matches[pick] ?? matches[0];
      if (m) apply(m.name);
    } else if (e.key === "Tab" && matches.length > 0) {
      e.preventDefault();
      setPick((p) => (p + (e.shiftKey ? matches.length - 1 : 1)) % matches.length);
    } else if (text === "" && e.key === " ") {
      e.preventDefault();
      if (slot?.type === "ban") apply(null);
    } else if (text === "" && e.key === "Backspace" && !editing) {
      e.preventDefault();
      undoGame(plan.id, game.gameNumber);
    } else if (e.key === "Escape") {
      setText("");
      setPick(0);
      setEditing(null);
    }
  };

  // Fearless: our players' tier 1 and 2 champions still open, counting this game's picks and bans too.
  const takenNow = actions.flatMap((a) => (a.champion ? [a.champion] : []));
  const budget = ours ? budgetFor(ours, league, [...locks.us, ...takenNow], usedInSeries(plan, game.gameNumber)) : [];
  const shown = message && message.seriesId === plan.id && message.gameNumber === game.gameNumber ? message : null;
  const recentCut = actions.length - RECENT;
  const recentBroke = broke.filter((b) => b.action && b.action.step > recentCut);
  const olderBroke = broke.filter((b) => !b.action || b.action.step <= recentCut);

  return (
    <div className="live">
      <header className="live-head">
        <button type="button" className="panel-button" onClick={onBack}>
          ← Series
        </button>
        <h2 className="live-title">Game {game.gameNumber}, live</h2>
        <span className="live-who">
          {game.side === "blue" ? "Blue" : "Red"} side, we pick {game.drafter}
        </span>
        <DraftViewToggle />
        <span className="live-spacer" />
        {game.live ? (
          <>
            <span className="panel-hint">Plan frozen at {new Date(game.live.frozenAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
            <button type="button" className="panel-button" onClick={() => startLive(plan.id, game.gameNumber)}>
              Refresh plan from Lab
            </button>
          </>
        ) : (
          <span className="panel-hint">No game plan for this game. The draft and Fearless locks are still tracked.</span>
        )}
      </header>

      {view === "side" && game.side && game.drafter ? (
        <SideBoard
          actions={actions}
          side={game.side}
          drafter={game.drafter}
          ourTeamId={plan.ourTeamId}
          opponentTeamId={plan.opponentTeamId}
          current={editing ?? next?.step}
          onSlot={onSlot}
          size="live"
        />
      ) : (
        <div className="live-strip" aria-label="Draft so far">
          {DRAFT_ORDER.map((s) => {
            const a = actions[s.step - 1];
            const party = s.drafter === game.drafter ? "us" : "them";
            const colour = party === "us" ? game.side : game.side === "blue" ? "red" : "blue";
            const gap = s.step === 7 || s.step === 13 || s.step === 17;
            return (
              <button
                type="button"
                key={s.step}
                disabled={!a}
                aria-pressed={editing === s.step}
                className={`live-slot entry-${colour} entry-${party}${(editing ?? next?.step) === s.step ? " entry-next" : ""}${gap ? " live-gap" : ""}${s.type === "ban" ? " live-ban" : ""}`}
                title={`${slotLabel(s.step)}, ${party === "us" ? "ours" : "theirs"}${a ? ". Click to change it" : ""}`}
                onClick={() => onSlot(s.step)}
              >
                <span className="entry-label">{slotLabel(s.step).replace(" ban ", "")}</span>
                {a ? a.champion ? <Champ name={a.champion} size={34} /> : <span className="entry-skip">none</span> : <span className="entry-empty" />}
              </button>
            );
          })}
        </div>
      )}

      <div className="live-body">
        <section className="live-col live-entry" aria-label="Enter the draft">
          {slot ? (
            <>
              <label className="live-on-clock" htmlFor="live-input">
                {editing ? "Change " : ""}
                {stepLabel(slot.step)}: <b className={slotOurs ? "live-ours" : "live-theirs"}>{slotOurs ? "our" : "their"} {slot.type}</b>
                {editing && <span className="muted"> (was {actions[editing - 1]?.champion ?? "no ban"}). Esc cancels</span>}
              </label>
              <input
                id="live-input"
                ref={inputRef}
                className="live-input"
                value={text}
                autoComplete="off"
                placeholder="Type a champion"
                onChange={(e) => {
                  setText(e.target.value);
                  setPick(0);
                }}
                onKeyDown={onKey}
              />
              <ul className="live-matches" aria-label="Matches">
                {matches.map((m, i) => (
                  <li key={m.name}>
                    <button type="button" aria-current={i === pick} className={m.unavailable ? "live-unavailable" : undefined} onClick={() => apply(m.name)}>
                      <Champ name={m.name} size={24} dim={m.unavailable} /> {m.name}
                      {m.unavailable && <span className="muted"> taken</span>}
                    </button>
                  </li>
                ))}
              </ul>
              {preview && !(shown && preview.error) && (
                <WhatIf
                  preview={preview}
                  slotText={`${slotOurs ? "we" : "they"} ${slot.type} ${preview.champion} at ${stepLabel(slot.step)}`}
                  nameOf={nameOf}
                  why={pressures.find((x) => x.champion === preview.champion)?.reasons.map((x) => reasonText(x, nameOf)) ?? []}
                />
              )}
              <p className="live-keys">
                <kbd>Enter</kbd> applies, <kbd>Tab</kbd> goes to the next match. In an empty field, <kbd>Space</kbd> skips a ban and <kbd>Backspace</kbd> undoes.
              </p>
            </>
          ) : (
            <div className="live-done">
              <p>
                <b>Draft complete.</b> How did it go?
              </p>
              <div className="panel-actions-inline">
                {(["win", "loss"] as const).map((o) => (
                  <button key={o} type="button" className="panel-button" aria-pressed={game.outcome === o} onClick={() => updateGame(plan.id, game.gameNumber, { outcome: o })}>
                    {o === "win" ? "We won" : "We lost"}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="panel-button panel-button-strong"
                onClick={() => {
                  endLive(plan.id, game.gameNumber);
                  onBack();
                }}
              >
                Done, back to the series
              </button>
              <button type="button" className="link" onClick={() => undoGame(plan.id, game.gameNumber)}>
                Undo the last step
              </button>
            </div>
          )}
          {shown && <p className={shown.kind === "error" ? "field-note" : "panel-warn"}>{shown.text}</p>}
          {stateFacts && snapshot && (
            <div className="live-state" aria-label="Draft state">
              <p className="list-title">Draft state</p>
              <DraftState snapshot={snapshot} facts={stateFacts} compact />
            </div>
          )}
        </section>

        <section className="live-col live-plan" aria-label="Where we are">
          {!live ? (
            <p className="panel-hint">Give this game a game plan in the Lab (Use for a game) to follow it here.</p>
          ) : live.offPlan ? (
            <div className="live-off">
              <p className="live-off-banner">Off plan</p>
              <button type="button" className="panel-button" onClick={sketch}>
                Sketch from here
              </button>
              <p className="panel-hint">Off the plan. Closest prepared positions:</p>
              {closest.length === 0 ? (
                <p className="no-data">None share a move with this draft.</p>
              ) : (
                <ul className="plain">
                  {closest.map((c) => (
                    <li key={c.branchId}>
                      <button type="button" className="link" onClick={() => onOpenPlaybook(c.branchId)}>
                        {nameOf(c.branchId)}
                      </button>{" "}
                      <span className="muted">
                        {c.shared} planned {c.shared === 1 ? "move" : "moves"} happened
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <>
              <p className="list-title">Position</p>
              <h3 className="live-position">{live.current.map((b) => nameOf(b.id)).join(" / ")}</h3>
              {live.current[0]?.note && <p className="plain">{live.current[0].note}</p>}
              <p className="list-title">Next for us</p>
              {live.next.length === 0 ? (
                <p className="no-data">Nothing more planned on this line.</p>
              ) : (
                <ul className="live-next">
                  {live.next.slice(0, 6).map((t) => (
                    <li key={`${t.champion}-${t.as}`} className={t.as === "maybe" ? "live-maybe" : undefined}>
                      <Champ name={t.champion} size={22} /> {plannedText(t)}
                    </li>
                  ))}
                </ul>
              )}
              <Variations branches={branches} pending={live.match.pending} nameOf={nameOf} />
            </>
          )}
          {live && live.blocked.length > 0 && (
            <div className="live-alert">
              <p className="list-title">Plan blocked</p>
              {live.blocked.map((b) => (
                <p key={b.branchId} className="panel-warn">
                  {nameOf(b.branchId)}: {b.tokens.map((t) => t.champion).join(", ")} {b.tokens.length === 1 ? "is" : "are"} gone.
                </p>
              ))}
            </div>
          )}
          {recentBroke.length > 0 && (
            <div className="live-alert">
              <p className="list-title">Just broke</p>
              {recentBroke.map((b) => (
                <p key={b.branchId} className="panel-warn">
                  {nameOf(b.branchId)}, at {b.action ? `${stepLabel(b.action.step)}: ${b.action.drafter === game.drafter ? "we" : "they"} ${b.action.type === "ban" ? "banned" : "picked"} ${b.action.champion ?? "nothing"}` : "the start"}
                </p>
              ))}
            </div>
          )}
          {olderBroke.length > 0 && (
            <details>
              <summary>Broken ({olderBroke.length})</summary>
              <ul className="plain">
                {olderBroke.map((b) => (
                  <li key={b.branchId}>{nameOf(b.branchId)}</li>
                ))}
              </ul>
            </details>
          )}
          {pressureContext && <PressureList pressures={pressures} source={pressureSource(pressureContext)} nameOf={nameOf} onTry={tryChampion} />}
        </section>

        <section className="live-col live-fearless" aria-label="Our champions left">
          <p className="list-title">Still open for us (5+ and 2-4 games)</p>
          {budget.length === 0 ? (
            <p className="no-data">No stats for our team.</p>
          ) : (
            budget.map((p) => {
              const open = [...p.tiers[0], ...p.tiers[1]];
              return (
                <div key={p.playerId} className="live-player">
                  <span className="live-player-name">
                    {p.name} <span className="muted role">{p.role}</span>
                  </span>
                  <span className="live-player-pool">
                    {open.length === 0 ? <span className="no-data">none left</span> : open.slice(0, 8).map((c) => <Champ key={c.champion} name={c.champion} size={24} />)}
                  </span>
                </div>
              );
            })
          )}
          <p className="panel-hint">
            {locks.us.length === 0 ? "Nothing locked by earlier games yet." : `${WHO.us} can't pick ${locks.us.length} champions from earlier games.`}
          </p>
        </section>
      </div>
    </div>
  );
}

function Variations({ branches, pending, nameOf }: { branches: Branch[]; pending: Branch[]; nameOf: (id: string) => string }) {
  if (pending.length === 0) return null;
  const parentOf = new Map(branches.map((b) => [b.id, b.parentId]));
  return (
    <>
      <p className="list-title">Waiting on</p>
      <ul className="plain">
        {pending.map((b) => (
          <li key={b.id}>
            <b>{triggerText(b.trigger)}</b> → {nameOf(b.id)}
            {parentOf.get(b.id) ? <span className="muted"> (from {nameOf(parentOf.get(b.id) as string)})</span> : null}
          </li>
        ))}
      </ul>
    </>
  );
}

interface PlanDiff {
  /** Positions the move would make current, when that changes. */
  moves: string[];
  breaks: string[];
  blocks: string[];
  starts: string[];
}

/** What a move changes in the playbook: where the draft would stand, what breaks, what it sets off. */
function planDiff(now: LivePlan, after: LivePlan): PlanDiff {
  const ids = (bs: readonly { id: string }[]) => new Set(bs.map((b) => b.id));
  const nowCurrent = ids(now.current);
  const broken = ids(now.match.broken);
  const blocked = new Set(now.blocked.map((b) => b.branchId));
  const live = ids(now.match.live);
  const moved = after.current.some((b) => !nowCurrent.has(b.id)) || after.current.length !== now.current.length;
  return {
    moves: moved ? after.current.map((b) => b.id) : [],
    breaks: after.match.broken.filter((b) => !broken.has(b.id)).map((b) => b.id),
    blocks: after.blocked.filter((b) => !blocked.has(b.branchId)).map((b) => b.branchId),
    starts: after.match.live.filter((b) => !live.has(b.id) && b.parentId !== null).map((b) => b.id),
  };
}

function WhatIf({ preview, slotText, nameOf, why }: { preview: { champion: string; error?: string; diff?: PlanDiff; then?: string[] }; slotText: string; nameOf: (id: string) => string; why: string[] }) {
  const names = (xs: string[]) => xs.map(nameOf).join(", ");
  const { diff } = preview;
  const quiet = diff && diff.moves.length + diff.breaks.length + diff.blocks.length + diff.starts.length === 0;
  return (
    <div className="live-whatif" aria-live="polite">
      <p className="list-title">What if {slotText}?</p>
      {preview.error ? (
        <p className="field-note">{preview.error}</p>
      ) : (
        <ul className="plain">
          {diff && diff.starts.length > 0 && <li>Sets off {names(diff.starts)}</li>}
          {diff && diff.moves.length > 0 && <li>Position becomes {names(diff.moves)}</li>}
          {diff && diff.breaks.length > 0 && <li className="panel-warn">Breaks {names(diff.breaks)}</li>}
          {diff && diff.blocks.length > 0 && <li className="panel-warn">Rules out a planned move in {names(diff.blocks)}</li>}
          {quiet && <li className="muted">The plan stays where it is.</li>}
          {preview.then && preview.then.length > 0 && <li className="muted">Pressure after it: {preview.then.join(", ")}</li>}
        </ul>
      )}
      {why.length > 0 && (
        <>
          <p className="list-title">Why {preview.champion} is under pressure</p>
          <ul className="plain pressure-why">
            {why.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </>
      )}
      <p className="muted">Nothing is entered until you press Enter.</p>
    </div>
  );
}
