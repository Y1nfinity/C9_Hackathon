import { DRAFT_ORDER, slotLabel } from "@c9/engine";
import type { Role, Token } from "@c9/model";
import { type KeyboardEvent as ReactKeyboardEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useEditor, useValue } from "tldraw";
import { useDraftStore } from "../store/draftStore";
import { containerOf, containSelected, labelSelected, looseSelection, selectedTokens, stepInOrOut } from "./labActions";
import type { LabelChange } from "./labels";
import { CONTAINER, HEADER_H, renaming } from "./shapes/ContainerShapeUtil";

const ROLES: Role[] = ["top", "jungle", "mid", "bot", "support"];

const KEYS: Record<string, LabelChange> = {
  u: { kind: "by", by: "us" },
  t: { kind: "by", by: "them" },
  p: { kind: "as", as: "pick" },
  b: { kind: "as", as: "ban" },
  m: { kind: "as", as: "maybe" },
  ...Object.fromEntries([1, 2, 3, 4, 5].map((n) => [String(n), { kind: "slot", n } as LabelChange])),
};

/** The value every token shares, or undefined when they differ. */
function shared<T>(tokens: readonly Token[], read: (t: Token) => T): T | undefined {
  const [first] = tokens;
  return first && tokens.every((t) => read(t) === read(first)) ? read(first) : undefined;
}

/** Floats above the selected champions and says what they mean. Works on many at once. */
export function LabelBar() {
  const editor = useEditor();
  const bar = useRef<HTMLDivElement>(null);
  const noteField = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState("");
  const all = useDraftStore((s) => s.tokens);

  const ids = useValue("selected tokens", () => selectedTokens(editor).map((s) => s.props.tokenId).join(" "), [editor]);
  const canContain = useValue("can contain", () => looseSelection(editor).length > 0, [editor]);
  const place = useValue(
    "label bar place",
    () => {
      if (!editor.isIn("select.idle") || selectedTokens(editor).length === 0) return null;
      const bounds = editor.getSelectionPageBounds();
      if (!bounds) return null;
      const top = editor.pageToViewport({ x: bounds.midX, y: bounds.y });
      const bottom = editor.pageToViewport({ x: bounds.midX, y: bounds.maxY });
      const view = editor.getViewportScreenBounds();
      // Keep clear of the header of the container the icons sit in: it has buttons too.
      const first = selectedTokens(editor)[0];
      const container = first && containerOf(editor, first);
      const box = container && editor.getShapePageBounds(container);
      const header = box && { top: editor.pageToViewport(box).y, bottom: editor.pageToViewport({ x: box.x, y: box.y + HEADER_H }).y };
      return { x: top.x, above: top.y, below: bottom.y, width: view.w, header };
    },
    [editor],
  );
  const tokens = ids ? ids.split(" ").flatMap((id) => all[id] ?? []) : [];
  const open = place !== null && tokens.length > 0;

  // Keep the bar on screen: above the selection if it fits, otherwise below.
  useLayoutEffect(() => {
    const el = bar.current;
    if (!el || !place) return;
    const half = el.offsetWidth / 2;
    el.style.left = `${Math.max(half + 8, Math.min(place.width - half - 8, place.x))}px`;
    let above = place.above - el.offsetHeight - 12;
    if (place.header && above < place.header.bottom && above + el.offsetHeight > place.header.top) above = place.header.top - el.offsetHeight - 8;
    el.style.top = `${above >= 8 ? above : place.below + 12}px`;
  });

  // Letter and number keys, only while the selection is all champions. Captured before tldraw's
  // own shortcuts (T is its text tool, B its pen), which still work the rest of the time.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable=true]") || (e.key === "Enter" && target?.closest("button"))) return;
      const selected = editor.getSelectedShapes();
      if (!editor.isIn("select.idle") || selected.length === 0) return;
      const key = e.key.toLowerCase();
      const only = editor.getOnlySelectedShape();
      const onlyTokens = selectedTokens(editor).length === selected.length;
      if (e.shiftKey) {
        // Plain C is the container tool; Shift+C boxes what is already selected.
        if (key === "c" && looseSelection(editor).length > 0) containSelected(editor);
        else if (key !== "enter" || !only || !stepInOrOut(editor, only)) return;
      } else if (key === "enter" && only?.type === CONTAINER) renaming.set(only.id);
      else if (onlyTokens && key === "l") noteField.current?.focus();
      else if (onlyTokens && KEYS[key]) labelSelected(editor, KEYS[key]);
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    document.addEventListener("keydown", onKey, { capture: true });
    return () => document.removeEventListener("keydown", onKey, { capture: true });
  }, [editor]);

  if (!open) return null;

  const by = shared(tokens, (t) => t.by);
  const as = shared(tokens, (t) => t.as);
  const step = shared(tokens, (t) => t.step);
  const role = shared(tokens, (t) => t.role);
  const notes = [...new Set(tokens.flatMap((t) => t.notes ?? []))];
  const change = (c: LabelChange) => labelSelected(editor, c);
  const steps = DRAFT_ORDER.filter((s) => as === undefined || s.type === (as === "ban" ? "ban" : "pick"));

  const toggle = (label: string, key: string, on: boolean, c: LabelChange) => (
    <button type="button" aria-pressed={on} title={`${label} (${key})`} onClick={() => change(c)}>
      {label}
    </button>
  );

  const onNoteKey = (e: ReactKeyboardEvent) => {
    if (e.key === "Enter" && note.trim()) {
      change({ kind: "addNote", note });
      setNote("");
    }
    if (e.key === "Enter" || e.key === "Escape") editor.getContainer().focus();
  };

  return (
    <div
      ref={bar}
      className="label-bar"
      role="toolbar"
      aria-label={`Labels for ${tokens.length === 1 ? tokens[0]?.champion : `${tokens.length} champions`}`}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <span className="label-group">
        {toggle("Us", "U", by === "us", { kind: "by", by: "us" })}
        {toggle("Them", "T", by === "them", { kind: "by", by: "them" })}
      </span>
      <span className="label-group">
        {toggle("Pick", "P", as === "pick", { kind: "as", as: "pick" })}
        {toggle("Ban", "B", as === "ban", { kind: "as", as: "ban" })}
        {toggle("Maybe", "M", as === "maybe", { kind: "as", as: "maybe" })}
      </span>
      <select
        aria-label="Draft slot"
        title="Draft slot (1 to 5)"
        value={step ?? ""}
        onChange={(e) => change({ kind: "step", step: e.target.value ? Number(e.target.value) : undefined })}
      >
        <option value="">Any slot</option>
        {steps.map((s) => (
          <option key={s.step} value={s.step}>
            {slotLabel(s.step)}
          </option>
        ))}
      </select>
      <select aria-label="Role" value={role ?? ""} onChange={(e) => change({ kind: "role", role: (e.target.value || undefined) as Role | undefined })}>
        <option value="">Any role</option>
        {ROLES.map((r) => (
          <option key={r} value={r}>
            {r[0]?.toUpperCase() + r.slice(1)}
          </option>
        ))}
      </select>
      <input
        ref={noteField}
        value={note}
        placeholder="Add a label"
        aria-label="Add your own label"
        title="Add your own label (L)"
        onChange={(e) => setNote(e.target.value)}
        onKeyDown={onNoteKey}
      />
      {notes.map((n) => (
        <button key={n} type="button" className="label-note" aria-label={`Remove label ${n}`} onClick={() => change({ kind: "removeNote", note: n })}>
          {n} ×
        </button>
      ))}
      {canContain && (
        <button type="button" title="Make container (Shift+C)" onClick={() => containSelected(editor)}>
          Make container
        </button>
      )}
      {tokens.length > 1 && (
        <button type="button" onClick={() => useDraftStore.getState().setTab("pieces")}>
          Save as piece
        </button>
      )}
    </div>
  );
}
