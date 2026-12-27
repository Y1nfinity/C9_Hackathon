import { createShapeId, type Editor, type TLFrameShape, toRichText } from "tldraw";
import { dismissHint } from "../FirstUseHint";
import { newId, useDraftStore } from "../store/draftStore";
import { fromExportFile } from "../store/persistedState";
import { packSeries, remapSeries } from "../share/pack";
import { loadExample } from "./example";
import { addTokens, type ContainerInput, continueFrom, createContainer, type TokenInput } from "./labActions";
import { createPlan, planIsEmpty, renamePlan } from "./plans";
import { CONTAINER_H, CONTAINER_W } from "./shapes/ContainerShapeUtil";

// Two ways into an empty Lab: the worked example (to see a finished plan) and the tutorial (to
// learn the moves on real containers). Each goes on a plan of its own, or on the open plan when
// that one is still empty.

export const EXAMPLE_PLAN = "Example: Cloud9 vs Team Liquid";
export const TUTORIAL_PLAN = "Tutorial";
const EXAMPLE_URL = `${import.meta.env.BASE_URL}example/draftgraph-example.json`;

/** Use the open plan if nothing is on it yet, otherwise make a new one. */
function planFor(editor: Editor, name: string, inPlace: boolean) {
  if (inPlace && planIsEmpty(editor)) renamePlan(editor, editor.getCurrentPageId(), name);
  else createPlan(editor, name);
}

/**
 * The example's containers, and its series in the Planner (game 1 won, game 2 lost, game 3 planned)
 * so the whole flow can be tried. If the series file can't be fetched, the containers still come.
 */
export async function addExamplePlan(editor: Editor, inPlace = false): Promise<void> {
  planFor(editor, EXAMPLE_PLAN, inPlace);
  const made = loadExample(editor);
  try {
    const res = await fetch(EXAMPLE_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const { state } = fromExportFile(await res.text());
    const seriesId = state.selectedSeriesId ?? Object.keys(state.seriesPlans)[0];
    const pack = seriesId ? packSeries(state, seriesId) : undefined;
    if (!pack) return;
    // The drawn containers have new ids; match them to the file's by name.
    const drawn = new Map(made.map((s) => [useDraftStore.getState().containers[String(s.meta.containerId)]?.name, String(s.meta.containerId)]));
    const ids = new Map(pack.containers.flatMap((c) => (drawn.has(c.name) ? [[c.id, drawn.get(c.name) as string] as const] : [])));
    const { series, playbooks } = remapSeries(pack, ids, newId);
    useDraftStore.getState().addCopiedSeries({ ...series, name: series.name || "Example: Cloud9 vs Team Liquid" }, playbooks);
  } catch (err) {
    console.warn("The example series couldn't be added; the example containers are still there.", err);
  }
}

// ---- the tutorial -----------------------------------------------------------------------------

const us = (champion: string, step?: number, more: Partial<TokenInput> = {}): TokenInput => ({ champion, by: "us", as: "pick", step, ...more });
const them = (champion: string, step?: number, more: Partial<TokenInput> = {}): TokenInput => ({ champion, by: "them", as: "pick", step, ...more });

/** The steps, in order. Each sits above the containers it lets you practise on. */
export const TUTORIAL_STEPS = [
  "1. Add champions. Drag one from the list on the right onto the canvas. With a container selected, clicking a name drops it in.",
  "2. Label them. Select champions and press U for us or T for them, then P pick, B ban or M maybe, and 1-5 for the slot. The bar above the selection does the same.",
  "3. Make a container. Press C and drag around the loose champions below, or select them and press Shift+C. Each container is read as one draft in the Reading tab.",
  '4. Branch. An arrow from one container to another means "if this happens", like the one below. Draw your own with A, and click an arrow to say what triggers it.',
  "5. Make it the plan. Select Our opening, open the Reading tab and choose Promote to a playbook. The Planner's live draft then follows it.",
  "6. Plans. Use the plan menu at the top left to start another plan or switch between them. Add the worked example to see a whole series.",
] as const;

const TRY_HERE: ContainerInput = { settings: { name: "Try it: drop champions here" }, rows: [] };
const TO_LABEL: ContainerInput = {
  settings: { name: "Try it: label these", note: "Orianna is labelled. Select Vi and Lee Sin and give them labels." },
  rows: [[us("Orianna", undefined, { role: "mid" }), { champion: "Vi" }, { champion: "Lee Sin" }]],
};
const OPENING: ContainerInput = {
  settings: { name: "Our opening", note: "Promote this one (step 5)." },
  rows: [[{ champion: "Cassiopeia", by: "us", as: "ban" }, { champion: "Vi", by: "them", as: "ban" }]],
};
const ANSWER: ContainerInput = {
  settings: { name: "If they ban Orianna", note: "The arrow from Our opening says when this applies." },
  rows: [[{ champion: "Orianna", by: "them", as: "ban" }, us("Syndra", undefined, { role: "mid" }), them("Lucian", undefined, { role: "bot" })]],
};

const NOTE = 220;
const COLUMN = CONTAINER_W + 120;

function note(editor: Editor, text: string, x: number, y: number) {
  editor.createShape({ id: createShapeId(), type: "note", x, y, props: { richText: toRichText(text), color: "yellow", size: "s", font: "sans", align: "start", verticalAlign: "start" } });
}

/** Open the tutorial plan if there is one, otherwise make it (on this plan if it's empty). */
export function openTutorial(editor: Editor): void {
  const existing = editor.getPages().find((p) => p.name === TUTORIAL_PLAN);
  if (existing) {
    dismissHint("lab");
    editor.setCurrentPage(existing.id);
    editor.zoomToFit({ animation: { duration: 300 } });
  } else addTutorialPlan(editor, true);
}

/** A plan that teaches by doing: numbered notes, each beside containers to try the step on. */
export function addTutorialPlan(editor: Editor, inPlace = false): void {
  dismissHint("lab"); // the notes say the same, and the hint would cover the first one
  planFor(editor, TUTORIAL_PLAN, inPlace);
  editor.markHistoryStoppingPoint("add tutorial");
  editor.selectNone();

  // Row one: steps 1-3, each note with its practice area underneath.
  // Below the tallest practice container (an empty one is full height) with room to breathe.
  const row2 = NOTE + 40 + CONTAINER_H + 120;
  TUTORIAL_STEPS.slice(0, 3).forEach((text, i) => note(editor, text, i * COLUMN, 0));
  createContainer(editor, TRY_HERE, { x: 0, y: NOTE + 40 });
  createContainer(editor, TO_LABEL, { x: COLUMN, y: NOTE + 40 });
  addTokens(editor, [{ champion: "Ahri" }, { champion: "Rell" }, { champion: "Jinx" }], { x: 2 * COLUMN + 60, y: NOTE + 110 });
  editor.selectNone();

  // Row two: branching and promoting on one pair, then plans.
  note(editor, TUTORIAL_STEPS[3], 0, row2);
  note(editor, TUTORIAL_STEPS[4], COLUMN, row2);
  note(editor, TUTORIAL_STEPS[5], 2 * COLUMN, row2);
  const opening = createContainer(editor, OPENING, { x: 0, y: row2 + NOTE + 40 });
  const answer = createContainer(editor, ANSWER, { x: COLUMN, y: row2 + NOTE + 40 });
  if (opening && answer) continueFrom(editor, opening as TLFrameShape, answer as TLFrameShape, { kind: "banned", champion: "Orianna", by: "them" });

  editor.selectNone();
  editor.zoomToFit({ animation: { duration: 300 } });
}
