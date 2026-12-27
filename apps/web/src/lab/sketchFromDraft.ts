import { slotLabel } from "@c9/engine";
import type { Board, SeriesGamePlan, SeriesPlan } from "@c9/model";
import type { Editor } from "tldraw";
import { createContainer, type TokenInput } from "./labActions";
import { createPlan } from "./plans";

// "Sketch from here": the draft so far, as a container on a plan of its own, so the coach can
// branch from where the game really is. The container reads as that game of the series, so the
// Fearless locks from earlier games apply. Returns the container's id.

export function sketchFromDraft(editor: Editor, plan: SeriesPlan, game: SeriesGamePlan, board: Board): string | undefined {
  const last = board.actions.at(-1);
  const at = last ? `after ${slotLabel(last.step)}` : "before the draft";
  createPlan(editor, `Game ${game.gameNumber} ${at}`);
  const tokens = board.actions.flatMap((a): TokenInput[] =>
    a.champion ? [{ champion: a.champion, by: a.drafter === board.ourDrafter ? "us" : "them", as: a.type, step: a.step, ...(a.role ? { role: a.role } : {}) }] : [],
  );
  const bans = tokens.filter((t) => t.as === "ban");
  const picks = tokens.filter((t) => t.as !== "ban");
  const shape = createContainer(
    editor,
    {
      settings: {
        name: `Game ${game.gameNumber}, ${at}`,
        note: "Copied from the live draft. Add what could come next and draw arrows to it.",
        ourSide: board.ourSide,
        ourDrafter: board.ourDrafter,
        teams: { us: plan.ourTeamId, ...(plan.opponentTeamId ? { them: plan.opponentTeamId } : {}) },
        readAs: { seriesId: plan.id, gameNumber: game.gameNumber },
      },
      rows: [bans, picks].filter((row) => row.length > 0),
    },
    { x: 0, y: 0 },
  );
  if (!shape) return undefined;
  editor.select(shape.id);
  editor.zoomToSelection({ animation: { duration: 200 } });
  return String(shape.meta.containerId);
}
