import type { Board, DraftAction, Drafter } from "@c9/model";
import { DRAFT_ORDER, type DraftStep } from "@c9/engine";
import { BaseBoxShapeUtil, HTMLContainer, type RecordProps, T, type TLShape, type TLShapeUtilCanBindOpts } from "tldraw";
import { iconFor, useChampions } from "../../data/champions";
import { useDraftStore } from "../../store/draftStore";

// A draft laid out slot by slot, for reading only. Boards made before the freeform Lab still show
// up this way, and T04 step 7 will use it as the "tidy view" of a container.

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

  override canBind({ bindingType }: TLShapeUtilCanBindOpts) {
    return bindingType === "arrow";
  }

  override component(shape: DraftBoardShape) {
    return (
      <HTMLContainer style={{ width: shape.props.w, height: shape.props.h }}>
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
  useChampions((s) => s.status); // re-render when icons arrive

  if (!board) return <div className="board board-missing">This board's data is missing. Delete it.</div>;

  return (
    <div className="board">
      <header className="board-head">
        <span className="board-name">{board.name ?? "Untitled draft"}</span>
        <span className="board-status">{board.actions.length} of 20 steps</span>
      </header>
      <div className="board-columns">
        {(["first", "second"] as const).map((drafter) => (
          <DrafterColumn key={drafter} board={board} drafter={drafter} />
        ))}
      </div>
    </div>
  );
}

function DrafterColumn({ board, drafter }: { board: Board; drafter: Drafter }) {
  const { ours, side } = sideOf(board, drafter);
  const byStep = new Map<number, DraftAction>(board.actions.map((a) => [a.step, a]));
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
        {stepsFor(drafter, "ban").map((s, i) => (
          <Slot key={s.step} step={s} action={byStep.get(s.step)} gapBefore={i === 3} />
        ))}
      </div>
      <ol className="picks">
        {stepsFor(drafter, "pick").map((s) => (
          <li key={s.step}>
            <span className="pick-label">{s.label}</span>
            <Slot step={s} action={byStep.get(s.step)} wide />
          </li>
        ))}
      </ol>
      {locked.length > 0 && <p className="locked">Fearless locked: {locked.join(", ")}</p>}
    </section>
  );
}

function Slot(props: { step: DraftStep; action: DraftAction | undefined; wide?: boolean; gapBefore?: boolean }) {
  const { step, action, wide, gapBefore } = props;
  const champ = action?.champion ?? null;
  const skipped = action !== undefined && champ === null;
  const icon = iconFor(champ);
  const cls = ["slot", `slot-${step.type}`, wide ? "slot-wide" : "", skipped ? "slot-skipped" : "", gapBefore ? "slot-gap" : ""]
    .filter(Boolean)
    .join(" ");
  return (
    <span className={cls} title={`Step ${step.step}`}>
      {icon && <img src={icon} alt="" draggable={false} />}
      {wide || !icon ? (
        <span className="slot-name">
          {slotText(champ, skipped, wide)}
          {action?.role && <span className="slot-role"> · {action.role}</span>}
        </span>
      ) : null}
    </span>
  );
}

/** Full name in pick slots; in small ban slots (when there's no icon) the first 4 letters. */
function slotText(champ: string | null, skipped: boolean, wide: boolean | undefined): string {
  if (skipped) return wide ? "No ban" : "None";
  if (!champ) return "";
  return wide ? champ : champ.replace(/[^A-Za-z]/g, "").slice(0, 4);
}
