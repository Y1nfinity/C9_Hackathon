import type { Piece } from "@c9/model";
import { type FormEvent, useState } from "react";
import { type Editor, useValue } from "tldraw";
import { iconFor } from "../data/champions";
import { useDraftStore } from "../store/draftStore";
import { addTokens, selectedTokens } from "./labActions";
import { describeLabels } from "./labels";
import { CONTAINER } from "./shapes/ContainerShapeUtil";

/** Drag data type for a piece dragged from here to the canvas. */
export const PIECE_DRAG = "application/x-draftgraph-piece";

const KINDS: { kind: Piece["kind"]; label: string }[] = [
  { kind: "pairing", label: "Pairing" },
  { kind: "block-play", label: "Block play" },
  { kind: "ban-set", label: "Ban set" },
  { kind: "comp-core", label: "Comp core" },
  { kind: "comp", label: "Full comp" },
];
const kindLabel = (kind: Piece["kind"]) => KINDS.find((k) => k.kind === kind)?.label ?? kind;

/** Token ids that "save as piece" would take: the selected icons, or what's in the selected container. */
function useSource(editor: Editor) {
  const tokens = useDraftStore((s) => s.tokens);
  const containers = useDraftStore((s) => s.containers);
  const ids = useValue("piece tokens", () => selectedTokens(editor).map((s) => s.props.tokenId).join(" "), [editor]);
  const containerId = useValue("piece container", () => {
    const only = editor.getOnlySelectedShape();
    return only?.type === CONTAINER ? String(only.meta.containerId) : "";
  }, [editor]);
  if (containerId) {
    const inside = Object.values(tokens).filter((t) => t.containerId === containerId && !t.removed);
    return { key: containerId, name: containers[containerId]?.name ?? "", note: containers[containerId]?.note, tokens: inside };
  }
  return { key: ids, name: "", note: undefined, tokens: ids.split(" ").flatMap((id) => tokens[id] ?? []) };
}

export function PiecesPanel({ editor }: { editor: Editor }) {
  const pieces = Object.values(useDraftStore((s) => s.pieces));
  const source = useSource(editor);
  return (
    <div className="panel-body">
      {source.tokens.length > 0 ? (
        <SavePiece key={source.key} source={source} />
      ) : (
        <p className="panel-hint">Select some champions, or a container, to save them as a piece you can use again.</p>
      )}
      {pieces.length > 0 && (
        <>
          <h2 className="panel-title">Your pieces</h2>
          <p className="panel-hint">Drag one onto the canvas or into a container. Each copy is separate.</p>
          <ul className="pieces">
            {pieces.map((p) => (
              <PieceRow key={p.id} editor={editor} piece={p} />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

type PieceText = Pick<Piece, "name" | "kind" | "note" | "identity" | "winCondition">;

function PieceFields({ value, onChange }: { value: PieceText; onChange: (v: PieceText) => void }) {
  return (
    <>
      <div className="two-fields">
        <label className="field">
          <span>Name</span>
          <input value={value.name} required onChange={(e) => onChange({ ...value, name: e.target.value })} />
        </label>
        <label className="field">
          <span>Kind</span>
          <select value={value.kind} onChange={(e) => onChange({ ...value, kind: e.target.value as Piece["kind"] })}>
            {KINDS.map((k) => (
              <option key={k.kind} value={k.kind}>
                {k.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {value.kind === "comp" && (
        <>
          <label className="field">
            <span>What it is</span>
            <input value={value.identity ?? ""} placeholder="Front-to-back teamfight" onChange={(e) => onChange({ ...value, identity: e.target.value })} />
          </label>
          <label className="field">
            <span>How it wins</span>
            <input value={value.winCondition ?? ""} placeholder="Third dragon with two items on bot" onChange={(e) => onChange({ ...value, winCondition: e.target.value })} />
          </label>
        </>
      )}
      <label className="field">
        <span>Note</span>
        <input value={value.note ?? ""} onChange={(e) => onChange({ ...value, note: e.target.value })} />
      </label>
    </>
  );
}

/** Drop blank text, and comp-only text on other kinds. */
const tidyText = ({ name, kind, note, identity, winCondition }: PieceText): PieceText => ({
  name: name.trim(),
  kind,
  note: note?.trim() || undefined,
  identity: (kind === "comp" && identity?.trim()) || undefined,
  winCondition: (kind === "comp" && winCondition?.trim()) || undefined,
});

function SavePiece({ source }: { source: ReturnType<typeof useSource> }) {
  const createPiece = useDraftStore((s) => s.createPiece);
  const champions = source.tokens.map((t) => t.champion);
  const [text, setText] = useState<PieceText>(() => ({
    name: source.name || champions.slice(0, 3).join(" + "),
    kind: source.tokens.every((t) => t.as === "ban") ? "ban-set" : champions.length === 2 ? "pairing" : champions.length === 5 ? "comp" : "comp-core",
    note: source.note,
  }));
  const [saved, setSaved] = useState(false);
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!text.name.trim()) return;
    createPiece({
      ...tidyText(text),
      tokens: source.tokens.map(({ champion, by, as, step, role, notes }) => ({ champion, by, as, step, role, notes })),
    });
    setSaved(true);
  };
  if (saved) return <p className="panel-hint">Saved as {text.name}.</p>;
  return (
    <form className="panel-section" onSubmit={save}>
      <h3>Save as a piece</h3>
      <p className="panel-hint">{champions.join(", ")}</p>
      <PieceFields value={text} onChange={setText} />
      <button type="submit" className="panel-button">
        Save piece
      </button>
    </form>
  );
}

function PieceRow({ editor, piece }: { editor: Editor; piece: Piece }) {
  const updatePiece = useDraftStore((s) => s.updatePiece);
  const deletePiece = useDraftStore((s) => s.deletePiece);
  const [draft, setDraft] = useState<PieceText | null>(null);
  const [sure, setSure] = useState(false);

  if (draft) {
    return (
      <li className="piece">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!draft.name.trim()) return;
            updatePiece(piece.id, tidyText(draft));
            setDraft(null);
          }}
        >
          <PieceFields value={draft} onChange={setDraft} />
          <span className="piece-buttons">
            <button type="submit">Save</button>
            <button type="button" onClick={() => setDraft(null)}>
              Cancel
            </button>
          </span>
        </form>
      </li>
    );
  }
  return (
    <li
      className="piece"
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData(PIECE_DRAG, piece.id);
        e.dataTransfer.effectAllowed = "copy";
      }}
    >
      <p className="piece-name">
        <b>{piece.name}</b> <span>{kindLabel(piece.kind)}</span>
      </p>
      <span className="piece-icons">
        {piece.tokens.map((t) => {
          const icon = iconFor(t.champion);
          const title = [t.champion, describeLabels(t)].filter(Boolean).join(", ");
          const key = `${t.champion}-${title}`;
          return icon ? <img key={key} src={icon} alt={t.champion} title={title} draggable={false} /> : <span key={key} title={title}>{t.champion}</span>;
        })}
      </span>
      {piece.identity && <p>{piece.identity}</p>}
      {piece.winCondition && <p>Wins by: {piece.winCondition}</p>}
      {piece.note && <p>{piece.note}</p>}
      <span className="piece-buttons">
        <button
          type="button"
          onClick={() => {
            addTokens(editor, piece.tokens);
            editor.focus();
          }}
        >
          Add to canvas
        </button>
        <button type="button" onClick={() => setDraft(piece)}>
          Edit
        </button>
        <button type="button" onBlur={() => setSure(false)} onClick={() => (sure ? deletePiece(piece.id) : setSure(true))}>
          {sure ? "Delete for good?" : "Delete"}
        </button>
      </span>
    </li>
  );
}
