import { getSnapshot, loadSnapshot } from "tldraw";
import { labEditor } from "../nav";
import { fromExportFile, toExportFile } from "../store/persistedState";
import { useDraftStore } from "../store/draftStore";
import { noteExported } from "../store/saveStatus";

// One file holds everything: the shared store and the Lab canvas. It's the coach's only backup,
// and how the demo data gets loaded.

export function exportAll(): void {
  const editor = labEditor();
  const canvas = editor ? getSnapshot(editor.store).document : undefined;
  const file = toExportFile(useDraftStore.getState(), canvas);
  const blob = new Blob([JSON.stringify(file)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `draftgraph-${file.savedAt.slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  noteExported();
}

/** Replace everything with a file's contents. Throws with a readable message. */
export function importAll(text: string): void {
  const { state, canvas } = fromExportFile(text);
  const editor = labEditor();
  // Store first, then the canvas: the canvas sync then finds every shape's record already there.
  useDraftStore.getState().importState(state);
  if (editor && canvas) {
    // The snapshot type is internal to tldraw; the file was written by getSnapshot above.
    loadSnapshot(editor.store, { document: canvas as ReturnType<typeof getSnapshot>["document"] });
    editor.clearHistory();
    editor.zoomToFit();
  }
}
