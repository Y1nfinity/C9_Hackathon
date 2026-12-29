import { type Editor, PageRecordType, type TLPageId } from "tldraw";
import { CONTAINER } from "./shapes/ContainerShapeUtil";

// A plan is one canvas page: separate boards for separate opponents or ideas. The store doesn't
// know about pages (containers, tokens and lines are kept by id whatever page they're on), so a
// plan is only ever a tldraw page with a name. Deleting one marks its containers removed, like
// deleting any container, and undo brings them back.

export interface Plan {
  id: TLPageId;
  name: string;
  /** Containers on it. */
  containers: number;
}

/** "Board 3" after Board 1 and Board 2: one more than the highest number used. */
export function nextPlanName(names: readonly string[]): string {
  const used = names.map((n) => Number(/^Board (\d+)$/.exec(n)?.[1] ?? 0));
  return `Board ${Math.max(0, ...used) + 1}`;
}

/** The name, or the name with " 2", " 3"… when it's taken. */
export function uniqueName(name: string, names: readonly string[]): string {
  if (!names.includes(name)) return name;
  let n = 2;
  while (names.includes(`${name} ${n}`)) n += 1;
  return `${name} ${n}`;
}

/** tldraw names new pages "Page 1", and boards were called plans until Dec 2026; here they're boards. */
export const tidyName = (name: string): string => name.replace(/^(?:Page|Plan) (\d+)$/, "Board $1");

export function listPlans(editor: Editor): Plan[] {
  const counts = new Map<string, number>();
  for (const shape of editor.store.query.records("shape").get()) {
    if (shape.type !== CONTAINER) continue;
    const page = editor.getAncestorPageId(shape);
    if (page) counts.set(page, (counts.get(page) ?? 0) + 1);
  }
  return editor.getPages().map((p) => ({ id: p.id, name: p.name, containers: counts.get(p.id) ?? 0 }));
}

/** Which plan each container is on, by container record id. */
export function containerPlans(editor: Editor): Map<string, TLPageId> {
  const out = new Map<string, TLPageId>();
  for (const shape of editor.store.query.records("shape").get()) {
    const page = shape.type === CONTAINER && typeof shape.meta.containerId === "string" ? editor.getAncestorPageId(shape) : undefined;
    if (page) out.set(String(shape.meta.containerId), page);
  }
  return out;
}

const names = (editor: Editor) => editor.getPages().map((p) => p.name);

/** Make a plan and open it. */
export function createPlan(editor: Editor, name?: string): TLPageId {
  const id = PageRecordType.createId();
  editor.markHistoryStoppingPoint("new plan");
  editor.createPage({ id, name: uniqueName(name ?? nextPlanName(names(editor)), names(editor)) });
  editor.setCurrentPage(id);
  return id;
}

export function renamePlan(editor: Editor, id: TLPageId, name: string): void {
  const clean = name.trim();
  const page = editor.getPage(id);
  if (!page || !clean || clean === page.name) return;
  editor.markHistoryStoppingPoint("rename plan");
  editor.renamePage(id, uniqueName(clean, names(editor).filter((n) => n !== page.name)));
}

/** A copy to try a variation on. Its containers get records of their own (the sync sees copies). */
export function duplicatePlan(editor: Editor, id: TLPageId): void {
  const page = editor.getPage(id);
  if (!page) return;
  const copy = PageRecordType.createId();
  editor.markHistoryStoppingPoint("duplicate plan");
  editor.duplicatePage(id, copy);
  editor.renamePage(copy, uniqueName(`${page.name} copy`, names(editor)));
  editor.setCurrentPage(copy);
}

/** The last plan can't go: the canvas always has one. */
export function deletePlan(editor: Editor, id: TLPageId): void {
  if (editor.getPages().length <= 1) return;
  editor.markHistoryStoppingPoint("delete plan");
  editor.deletePage(id);
}

/** Rename tldraw's default "Page N" names once, without an undo step. */
export function tidyPlanNames(editor: Editor): void {
  const renames = editor.getPages().filter((p) => tidyName(p.name) !== p.name);
  if (renames.length === 0) return;
  editor.run(() => {
    for (const p of renames) editor.renamePage(p.id, uniqueName(tidyName(p.name), names(editor)));
  }, { history: "ignore" });
}

/** Whether the open plan has nothing on it. */
export const planIsEmpty = (editor: Editor): boolean => editor.getCurrentPageShapeIds().size === 0;
