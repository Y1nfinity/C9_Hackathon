import { promotable } from "@c9/engine";
import type { SeriesGamePlan, SeriesPlan, Trigger } from "@c9/model";
import type { Editor, TLFrameShape } from "tldraw";
import { continueFrom, createContainer } from "../lab/labActions";
import { CONTAINER_W } from "../lab/shapes/ContainerShapeUtil";
import { useDraftStore } from "../store/draftStore";

// Starting shapes for common plays. They lay out empty containers and arrows in the Lab, with the
// triggers' champions left blank: the coach fills in the champions. No stats, no suggested picks.

interface Template {
  id: string;
  name: string;
  about: string;
  root: { name: string; note: string };
  children: { name: string; note: string; trigger: Trigger }[];
}

export const TEMPLATES: Template[] = [
  {
    id: "match-ban",
    name: "Match-ban trade",
    about: "We ban one of theirs; plan for whether they ban one of ours back.",
    root: { name: "Ban trade", note: "Our first-phase bans, and the champion we expect them to take away from us." },
    children: [
      { name: "They match", note: "They ban our champion back. What do we open with now?", trigger: { kind: "banned", champion: "", by: "them" } },
      { name: "They let it through", note: "Still open when our first pick comes up.", trigger: { kind: "open-at", champion: "", step: 7 } },
    ],
  },
  {
    id: "r3-block",
    name: "R3 block play",
    about: "Hold the last first-rotation pick to take a champion they want.",
    root: { name: "First rotation", note: "Our first picks, leaving R3 to block." },
    children: [
      { name: "Block at R3", note: "Their target is still open at R3: take it.", trigger: { kind: "open-at", champion: "", step: 12 } },
      { name: "They took it", note: "They picked it before R3. Our usual R3 instead.", trigger: { kind: "picked", champion: "", by: "them" } },
    ],
  },
  {
    id: "double-blind",
    name: "Double blind at B2/B3",
    about: "Two blind picks after seeing R1 and R2.",
    root: { name: "B1 and their answer", note: "Our B1, and what R1 and R2 tell us." },
    children: [
      { name: "They show their bot lane", note: "Answer with a double blind that doesn't care.", trigger: { kind: "picked", champion: "", by: "them" } },
      { name: "They take our B2", note: "Our planned B2 is gone: the backup pair.", trigger: { kind: "picked", champion: "", by: "them" } },
    ],
  },
];

/** Lay out a template to the right of everything on the canvas and promote it to the game. */
export function layOutTemplate(editor: Editor, template: Template, plan: SeriesPlan, game: SeriesGamePlan): string | undefined {
  const bounds = editor.getCurrentPageBounds();
  const x = bounds ? bounds.maxX + 200 : 0;
  const y = bounds ? bounds.y : 0;
  const settings = {
    teams: { us: plan.ourTeamId || undefined, them: plan.opponentTeamId || undefined },
    ...(game.side ? { ourSide: game.side } : {}),
    ...(game.drafter ? { ourDrafter: game.drafter } : {}),
  };
  editor.markHistoryStoppingPoint(`template ${template.id}`);
  const root = createContainer(editor, { settings: { ...settings, name: template.root.name, note: template.root.note }, rows: [] }, { x, y: y + 200 });
  if (!root) return undefined;
  const made: TLFrameShape[] = [root];
  template.children.forEach((child, i) => {
    const shape = createContainer(editor, { settings: { name: child.name, note: child.note }, rows: [] }, { x: x + CONTAINER_W + 260, y: y + i * 400 });
    if (!shape) return;
    made.push(shape);
    continueFrom(editor, root, shape, child.trigger);
  });

  const store = useDraftStore.getState();
  const rootId = String(root.meta.containerId);
  const check = promotable({ tokens: store.tokens, containers: store.containers, lines: store.lines }, [rootId]);
  if (!check.ok) return undefined;
  store.createPlaybook({ name: template.name, seriesId: plan.id, gameNumber: game.gameNumber, rootContainerId: rootId, mainLine: [rootId] });
  return made.length > 0 ? rootId : undefined;
}
