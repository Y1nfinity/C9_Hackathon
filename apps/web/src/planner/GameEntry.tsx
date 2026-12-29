import { useState } from "react";
import { DRAFT_ORDER, type SeriesLocks, slotLabel } from "@c9/engine";
import type { Drafter, GameOutcome, SeriesGamePlan, SeriesPlan, Side } from "@c9/model";
import { ChampionPicker } from "../lab/ChampionPicker";
import { useDraftStore } from "../store/draftStore";
import { Champ } from "./common";
import { useDraftView } from "./draftView";
import { mapSideLabel } from "./sideLayout";
import { DraftViewToggle, SideBoard } from "./SideBoard";

// One game's draft as it happened, entered step by step. Every move goes through the engine, so
// a pick Fearless has taken is refused with the reason.

const PHASES = [
  { label: "Bans", steps: [1, 2, 3, 4, 5, 6] },
  { label: "Picks", steps: [7, 8, 9, 10, 11, 12] },
  { label: "Bans", steps: [13, 14, 15, 16] },
  { label: "Picks", steps: [17, 18, 19, 20] },
];

export function GameEntry({ plan, game, locks }: { plan: SeriesPlan; game: SeriesGamePlan; locks: SeriesLocks }) {
  const view = useDraftView();
  /** By side, steps are labelled by map side as on a broadcast; in order, by pick order. */
  const stepLabel = (step: number) => (view === "side" && game.side && game.drafter ? mapSideLabel(step, game.side, game.drafter) : slotLabel(step));
  const updateGame = useDraftStore((s) => s.updateGame);
  const playGame = useDraftStore((s) => s.playGame);
  const undoGame = useDraftStore((s) => s.undoGame);
  const clearGame = useDraftStore((s) => s.clearGame);
  const message = useDraftStore((s) => s.gameMessage);
  const actions = game.result?.actions ?? [];
  const started = actions.length > 0;
  const next = DRAFT_ORDER[actions.length];
  const ready = Boolean(game.side && game.drafter);
  const ours = (drafter: Drafter) => drafter === game.drafter;
  const shown = message && message.seriesId === plan.id && message.gameNumber === game.gameNumber ? message : null;
  const play = (champion: string | null) => playGame(plan.id, game.gameNumber, champion);
  const replaceGameStep = useDraftStore((s) => s.replaceGameStep);
  // A filled slot can be changed in place; the rest of the draft is checked again.
  const [editing, setEditing] = useState<number | null>(null);
  const editSlot = editing ? DRAFT_ORDER[editing - 1] : undefined;
  const editWas = editing ? actions[editing - 1]?.champion : undefined;
  const change = (champion: string | null) => editing && replaceGameStep(plan.id, game.gameNumber, editing, champion) && setEditing(null);

  // An earlier game edited after this one was entered can leave picks here that Fearless now forbids.
  const nowLocked = actions.filter((a) => a.type === "pick" && a.champion && locks.lockedOut[ours(a.drafter) ? "us" : "them"].includes(a.champion));
  const lockedCount = new Set([...locks.lockedOut.us, ...locks.lockedOut.them]).size;

  return (
    <section className="card" aria-labelledby={`draft-${game.gameNumber}`}>
      <h3 id={`draft-${game.gameNumber}`} className="card-title">
        Game {game.gameNumber} draft
      </h3>
      <div className="two-fields">
        <label className="field">
          <span>Our side</span>
          <select value={game.side ?? ""} disabled={started} onChange={(e) => updateGame(plan.id, game.gameNumber, { side: (e.target.value || undefined) as Side | undefined })}>
            <option value="">Not chosen</option>
            <option value="blue">Blue</option>
            <option value="red">Red</option>
          </select>
        </label>
        <label className="field">
          <span>We pick</span>
          <select
            value={game.drafter ?? ""}
            disabled={started}
            onChange={(e) => updateGame(plan.id, game.gameNumber, { drafter: (e.target.value || undefined) as Drafter | undefined })}
          >
            <option value="">Not chosen</option>
            <option value="first">First</option>
            <option value="second">Second</option>
          </select>
        </label>
      </div>
      {started && <p className="panel-hint">Clear the draft to change side or pick order.</p>}
      <p className="panel-hint">
        {plan.fearless === "off"
          ? "Fearless is off for this series."
          : lockedCount === 0
            ? "Nothing is locked by Fearless yet."
            : `${lockedCount} champions locked by earlier games.`}
        {locks.missing.length > 0 && <span className="panel-warn"> Game {locks.missing.join(", ")} has no draft entered, so its picks aren't locked.</span>}
        {locks.partial.length > 0 && <span className="panel-warn"> Game {locks.partial.join(", ")} is only partly entered.</span>}
      </p>

      <div className="entry-view-row">
        <DraftViewToggle />
      </div>
      {view === "side" && game.side && game.drafter ? (
        <SideBoard
          actions={actions}
          side={game.side}
          drafter={game.drafter}
          ourTeamId={plan.ourTeamId}
          opponentTeamId={plan.opponentTeamId}
          current={editing ?? (ready ? next?.step : undefined)}
          onSlot={(step) => setEditing(editing === step ? null : step)}
        />
      ) : (
        <div className="entry-board" aria-label="Draft">
          {PHASES.map((phase) => (
            <div key={phase.steps[0]} className="entry-phase">
              <span className="entry-phase-label">{phase.label}</span>
              {phase.steps.map((step) => {
                const slot = DRAFT_ORDER[step - 1];
                const action = actions[step - 1];
                const party = !slot || !game.drafter ? "" : ours(slot.drafter) ? "us" : "them";
                // Tint by map side, so red is red whoever we are.
                const colour = !party || !game.side ? "" : party === "us" ? game.side : game.side === "blue" ? "red" : "blue";
                const isNext = next?.step === step && ready;
                return (
                  <button
                    type="button"
                    key={step}
                    disabled={!action}
                    aria-pressed={editing === step}
                    className={`entry-slot entry-${party} entry-${colour}${isNext ? " entry-next" : ""}${editing === step ? " entry-editing" : ""}`}
                    title={`${slotLabel(step)}${party ? `, ${party === "us" ? "ours" : "theirs"}` : ""}${action ? ". Click to change it" : ""}`}
                    onClick={() => setEditing(editing === step ? null : step)}
                  >
                    <span className="entry-label">{slotLabel(step).replace(" ban ", "")}</span>
                    {action ? action.champion ? <Champ name={action.champion} size={30} /> : <span className="entry-skip">none</span> : <span className="entry-empty" />}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}

      {editing && editSlot ? (
        <div className="entry-input">
          <ChampionPicker
            key={`edit-${editing}`}
            label={`Change ${stepLabel(editing)}: ${ours(editSlot.drafter) ? "our" : "their"} ${editSlot.type} (was ${editWas ?? "no ban"})`}
            value=""
            clearAfter
            onPick={(champion) => champion && change(champion)}
          />
          <div className="panel-actions-inline">
            {editSlot.type === "ban" && (
              <button type="button" className="panel-button" onClick={() => change(null)}>
                No ban
              </button>
            )}
            <button type="button" className="panel-button" onClick={() => setEditing(null)}>
              Cancel
            </button>
          </div>
        </div>
      ) : !ready ? (
        <p className="panel-hint">Choose our side and pick order to enter the draft.</p>
      ) : next ? (
        <div className="entry-input">
          <ChampionPicker
            key={`${game.gameNumber}-${actions.length}`}
            label={`${stepLabel(next.step)}: ${ours(next.drafter) ? "our" : "their"} ${next.type}`}
            value=""
            clearAfter
            onPick={(champion) => champion && play(champion)}
          />
          <div className="panel-actions-inline">
            {next.type === "ban" && (
              <button type="button" className="panel-button" onClick={() => play(null)}>
                No ban
              </button>
            )}
            <button type="button" className="panel-button" disabled={!started} onClick={() => undoGame(plan.id, game.gameNumber)}>
              Undo
            </button>
            <button type="button" className="panel-button panel-button-quiet" disabled={!started} onClick={() => clearGame(plan.id, game.gameNumber)}>
              Clear
            </button>
          </div>
        </div>
      ) : (
        <div className="panel-actions-inline">
          <span className="panel-hint">Draft complete.</span>
          <button type="button" className="panel-button" onClick={() => undoGame(plan.id, game.gameNumber)}>
            Undo
          </button>
        </div>
      )}
      {shown && <p className={shown.kind === "error" ? "field-note" : "panel-warn"}>{shown.text}</p>}
      {nowLocked.length > 0 && (
        <p className="panel-warn">
          {nowLocked.map((a) => a.champion).join(", ")} {nowLocked.length === 1 ? "is" : "are"} now locked by an earlier game. Check the earlier drafts.
        </p>
      )}

      <div className="outcome-row">
        <span className="field">Result</span>
        {(["win", "loss"] as GameOutcome[]).map((o) => (
          <button
            key={o}
            type="button"
            className="panel-button"
            aria-pressed={game.outcome === o}
            onClick={() => updateGame(plan.id, game.gameNumber, { outcome: game.outcome === o ? undefined : o })}
          >
            {o === "win" ? "We won" : "We lost"}
          </button>
        ))}
      </div>
    </section>
  );
}
