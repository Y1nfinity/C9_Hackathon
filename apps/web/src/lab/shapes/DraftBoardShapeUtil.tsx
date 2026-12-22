import type { Board, DraftAction, Drafter } from "@c9/model";
import { DRAFT_ORDER, type DraftStep } from "@c9/engine";
import { BaseBoxShapeUtil, HTMLContainer, type RecordProps, stopEventPropagation, T, type TLShape } from "tldraw";
import { iconFor, useChampions } from "../../data/champions";
import { useDraftStore } from "../../store/draftStore";

// A draft board on the Lab canvas. The shape stores only the board's id (plus size); the
// board itself lives in the shared store and every move goes through the engine.

export const DRAFT_BOARD = "draft-board";

declare module "tldraw" {
  export interface TLGlobalShapePropsMap {
    [DRAFT_BOARD]: { w: number; h: number; boardId: string };
  }
}

export type DraftBoardShape = TLShape<typeof DRAFT_BOARD>;

export const BOARD_W = 560;
export const BOARD_H = 372;

export class DraftBoardShapeUtil extends BaseBoxShapeUtil<DraftBoardShape> {
  static override type = DRAFT_BOARD;
  static override props: RecordProps<DraftBoardShape> = { w: T.number, h: T.number, boardId: T.string };

  override getDefaultProps(): DraftBoardShape["props"] {
    return { w: BOARD_W, h: BOARD_H, boardId: "" };
  }

  override canResize() {
    return false;
  }

  override component(shape: DraftBoardShape) {
    return (
      <HTMLContainer style={{ width: shape.props.w, height: shape.props.h, pointerEvents: "all" }}>
        <DraftBoardView boardId={shape.props.boardId} />
      </HTMLContainer>
    );
  }

  override indicator(shape: DraftBoardShape) {
    return <rect width={shape.props.w} height={shape.props.h} rx={10} />;
  }
}

const stepsFor = (drafter: Drafter, type: "ban" | "pick") =>
  DRAFT_ORDER.filter((s) => s.drafter === drafter && s.type === type);

function sideOf(board: Board, drafter: Drafter) {
  const ours = drafter === board.ourDrafter;
  const side = ours ? board.ourSide : board.ourSide === "blue" ? "red" : "blue";
  return { ours, side };
}

function DraftBoardView({ boardId }: { boardId: string }) {
  const board = useDraftStore((s) => s.boards[boardId]);
  const selected = useDraftStore((s) => s.selectedBoardId === boardId);
  const message = useDraftStore((s) => (s.message?.boardId === boardId ? s.message : null));
  const undo = useDraftStore((s) => s.undo);
  const clear = useDraftStore((s) => s.clear);
  const play = useDraftStore((s) => s.play);
  useChampions((s) => s.status); // re-render when icons arrive

  if (!board) {
    return <div className="board board-missing">This board's data is missing. Delete it and create a new one.</div>;
  }

  const next = DRAFT_ORDER[board.actions.length];
  const done = !next;
  const nextOwner = next ? (next.drafter === board.ourDrafter ? "us" : "them") : null;

  return (
    <div className={`board${selected ? " board-selected" : ""}`}>
      <header className="board-head">
        <span className="board-name">{board.name ?? "Untitled draft"}</span>
        <span className="board-status">
          {done
            ? "Draft complete"
            : `Step ${next.step}: ${nextOwner === "us" ? "our" : "their"} ${next.type}${next.label ? ` (${next.label})` : ""}`}
        </span>
      </header>
      <div className="board-columns">
        {(["first", "second"] as const).map((drafter) => (
          <DrafterColumn key={drafter} board={board} drafter={drafter} next={next} />
        ))}
      </div>
      <footer className="board-foot">
        {message ? (
          <span className={`board-msg board-msg-${message.kind}`} role="status">
            {message.text}
          </span>
        ) : (
          <span className="board-hint">{selected ? "Pick from the palette to fill the highlighted slot." : "Select this board to fill it."}</span>
        )}
        <span className="board-actions">
          <button type="button" onPointerDown={stopEventPropagation} disabled={next?.type !== "ban"} onClick={() => play(null, boardId)}>
            Skip ban
          </button>
          <button type="button" onPointerDown={stopEventPropagation} disabled={board.actions.length === 0} onClick={() => undo(boardId)}>
            Undo
          </button>
          <button type="button" onPointerDown={stopEventPropagation} disabled={board.actions.length === 0} onClick={() => clear(boardId)}>
            Clear
          </button>
        </span>
      </footer>
    </div>
  );
}

function DrafterColumn({ board, drafter, next }: { board: Board; drafter: Drafter; next: DraftStep | undefined }) {
  const { ours, side } = sideOf(board, drafter);
  const byStep = new Map<number, DraftAction>(board.actions.map((a) => [a.step, a]));
  const bans = stepsFor(drafter, "ban");
  const picks = stepsFor(drafter, "pick");
  const locked = ours ? board.lockedOut.us : board.lockedOut.them;

  return (
    <section className={`col col-${side}`} aria-label={`${ours ? "Our" : "Their"} draft, ${side} side`}>
      <h3 className="col-head">
        {ours ? "Us" : "Them"}
        <span className="col-sub">
          {side === "blue" ? "Blue" : "Red"} side, {drafter} pick
        </span>
      </h3>
      <div className="bans">
        {bans.map((s, i) => (
          <Slot key={s.step} step={s} action={byStep.get(s.step)} isNext={next?.step === s.step} gapBefore={i === 3} />
        ))}
      </div>
      <ol className="picks">
        {picks.map((s) => (
          <li key={s.step}>
            <span className="pick-label">{s.label}</span>
            <Slot step={s} action={byStep.get(s.step)} isNext={next?.step === s.step} wide />
          </li>
        ))}
      </ol>
      {locked.length > 0 && <p className="locked">Fearless locked: {locked.join(", ")}</p>}
    </section>
  );
}

function Slot(props: { step: DraftStep; action: DraftAction | undefined; isNext: boolean; wide?: boolean; gapBefore?: boolean }) {
  const { step, action, isNext, wide, gapBefore } = props;
  const champ = action?.champion ?? null;
  const skipped = action !== undefined && champ === null;
  const icon = iconFor(champ);
  const cls = [
    "slot",
    `slot-${step.type}`,
    wide ? "slot-wide" : "",
    isNext ? "slot-next" : "",
    skipped ? "slot-skipped" : "",
    gapBefore ? "slot-gap" : "",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <span className={cls} title={`Step ${step.step}`}>
      {icon && <img src={icon} alt="" draggable={false} />}
      {wide || !icon ? <span className="slot-name">{slotText(champ, skipped, wide)}</span> : null}
    </span>
  );
}

/** Full name in pick slots; in small ban slots (when there's no icon) the first 4 letters. */
function slotText(champ: string | null, skipped: boolean, wide: boolean | undefined): string {
  if (skipped) return wide ? "No ban" : "None";
  if (!champ) return "";
  return wide ? champ : champ.replace(/[^A-Za-z]/g, "").slice(0, 4);
}
