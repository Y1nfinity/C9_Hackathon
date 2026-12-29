import { useEffect, useRef } from "react";
import type { Editor } from "tldraw";
import { type LabTab, useDraftStore } from "../store/draftStore";
import { addTokens } from "./labActions";
import { Palette } from "./Palette";
import { PiecesPanel } from "./PiecesPanel";
import { ReadingPanel } from "./ReadingPanel";

const TABS: { tab: LabTab; label: string }[] = [
  { tab: "champions", label: "Champions" },
  { tab: "reading", label: "This draft" },
  { tab: "pieces", label: "Saved pieces" },
];

export function SidePanel({ editor }: { editor: Editor | null }) {
  const tab = useDraftStore((s) => s.tab);
  const setTab = useDraftStore((s) => s.setTab);
  const lineId = useDraftStore((s) => s.selectedLineId);

  // Selecting an arrow shows what it means, and letting go returns to where you were.
  const before = useRef<LabTab | null>(null);
  useEffect(() => {
    const current = useDraftStore.getState().tab;
    if (lineId && current !== "reading") {
      before.current = current;
      setTab("reading");
    } else if (!lineId && before.current) {
      if (current === "reading") setTab(before.current);
      before.current = null;
    }
  }, [lineId, setTab]);

  return (
    <aside className="palette" aria-label="Lab tools">
      <div className="palette-modes" role="tablist">
        {TABS.map((t) => (
          <button key={t.tab} type="button" role="tab" aria-selected={tab === t.tab || (t.tab === "champions" && tab === "tags")} onClick={() => setTab(t.tab)}>
            {t.label}
          </button>
        ))}
      </div>
      {(tab === "champions" || tab === "tags") && (
        <Palette
          mode={tab}
          onAdd={(champion, byKeyboard) => {
            if (!editor) return;
            addTokens(editor, [{ champion }]);
            if (!byKeyboard) editor.focus(); // so the label keys and Delete work straight away
          }}
        />
      )}
      {editor && tab === "reading" && <ReadingPanel editor={editor} />}
      {editor && tab === "pieces" && <PiecesPanel editor={editor} />}
    </aside>
  );
}
