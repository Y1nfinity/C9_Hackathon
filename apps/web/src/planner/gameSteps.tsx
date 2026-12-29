import { DRAFT_ORDER } from "@c9/engine";
import type { SeriesGamePlan } from "@c9/model";

// A game page runs in four steps: side and order, game plan, live draft, review.
export type StepId = "side" | "plan" | "live" | "review";

const SIDE_NAME = { blue: "Blue", red: "Red" } as const;

/** A game's four steps, each with whether it's done and a few words on where it stands. */
export type GameStep = { id: StepId; label: string; done: boolean; status: string };

export function gameSteps(game: SeriesGamePlan, planName?: string): GameStep[] {
  const entered = game.result?.actions.length ?? 0;
  const complete = entered >= DRAFT_ORDER.length;
  return [
    { id: "side", label: "Side and order", done: Boolean(game.side && game.drafter), status: game.side && game.drafter ? `${SIDE_NAME[game.side]}, picking ${game.drafter}` : "Not chosen" },
    { id: "plan", label: "Game plan", done: Boolean(planName), status: planName ?? "None yet" },
    {
      id: "live",
      label: "Live draft",
      done: complete,
      status: complete ? (game.outcome ? (game.outcome === "win" ? "Done, won" : "Done, lost") : "Done") : entered > 0 ? `${entered} of ${DRAFT_ORDER.length} steps` : "Not started",
    },
    { id: "review", label: "Review", done: game.review?.grade !== undefined, status: game.review?.grade !== undefined ? "Graded" : entered > 0 ? "Ready" : "After the draft" },
  ];
}

/** The four steps as tabs: number or tick, name, and where each stands. */
export function StepBar({ gameNumber, steps, open, onOpen }: { gameNumber: number; steps: GameStep[]; open: StepId; onOpen: (step: StepId) => void }) {
  return (
    <nav className="game-steps" role="tablist" aria-label={`Game ${gameNumber} steps`}>
      {steps.map((st, i) => (
        <button key={st.id} type="button" role="tab" aria-selected={st.id === open} className={`game-step${st.done ? " step-done" : ""}`} onClick={() => onOpen(st.id)}>
          <span className="step-num" aria-hidden="true">
            {st.done ? "\u2713" : i + 1}
          </span>
          <span className="step-text">
            <b>{st.label}</b>
            <span className="step-status">{st.status}</span>
          </span>
        </button>
      ))}
    </nav>
  );
}
