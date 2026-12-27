import type { Editor, TLFrameShape } from "tldraw";
import { continueFrom, createContainer, type TokenInput } from "../lab/labActions";
import { createPlan } from "../lab/plans";
import { CONTAINER_W } from "../lab/shapes/ContainerShapeUtil";
import { newId, useDraftStore } from "../store/draftStore";
import { layoutOrder, remapSeries, type SharePack } from "./pack";

// "Copy into my workspace": the only path from a share into the coach's own data, and only when
// they ask. Containers are drawn fresh on a plan of their own (new ids, so nothing of theirs is
// overwritten), then the series and playbooks are saved pointing at them.

const COLUMN = CONTAINER_W + 260;
const ROW = 460;

/** Returns the new series id, or undefined when the Lab isn't ready. */
export function copyIntoWorkspace(editor: Editor, pack: SharePack): string | undefined {
  createPlan(editor, `Shared: ${pack.series.name || "a shared series"}`);
  const bounds = editor.getCurrentPageBounds();
  const x0 = bounds ? bounds.maxX + 300 : 0;
  const y0 = bounds ? bounds.y : 0;
  editor.markHistoryStoppingPoint("copy shared series");

  const shapes = new Map<string, TLFrameShape>();
  const ids = new Map<string, string>();
  for (const { container, depth, row } of layoutOrder(pack)) {
    const tokens = pack.tokens
      .filter((t) => t.containerId === container.id)
      .map(({ champion, by, as, step, role, notes }): TokenInput => ({ champion, by, as, step, role, notes }));
    const { id: _id, removed: _removed, ...settings } = container;
    const shape = createContainer(editor, { settings, rows: tokens.length > 0 ? [tokens] : [] }, { x: x0 + depth * COLUMN, y: y0 + row * ROW });
    if (!shape) continue;
    shapes.set(container.id, shape);
    ids.set(container.id, String(shape.meta.containerId));
  }
  for (const line of pack.lines) {
    const from = shapes.get(line.fromId);
    const to = shapes.get(line.toId);
    if (from && to) continueFrom(editor, from, to, line.trigger, line.note);
  }

  const store = useDraftStore.getState();
  const { series, playbooks } = remapSeries(pack, ids, newId);
  store.addCopiedSeries(series, playbooks);

  const opponent = pack.series.opponentTeamId;
  if (pack.scoutNote && opponent) {
    const mine = store.scoutNotes[opponent];
    if (!mine) store.setScoutNote(opponent, pack.scoutNote);
    else if (!mine.includes(pack.scoutNote)) store.setScoutNote(opponent, `${mine}\n\nFrom the shared series:\n${pack.scoutNote}`);
  }
  return series.id;
}
