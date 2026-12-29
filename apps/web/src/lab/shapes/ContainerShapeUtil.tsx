import { useRef, useState } from "react";
import {
  atom,
  type Editor,
  FrameShapeTool,
  FrameShapeUtil,
  Group2d,
  HTMLContainer,
  Rectangle2d,
  stopEventPropagation,
  type TLDragShapesOverInfo,
  type TLFrameShape,
  type TLShape,
  type TLShapeId,
  useEditor,
  useValue,
  Vec,
} from "tldraw";
import { iconFor, useChampions } from "../../data/champions";
import { useDraftStore } from "../../store/draftStore";
import { useNav } from "../../nav";
import { changeContainer, setCollapsed } from "../labActions";
import { statusText, useReadings } from "../readings";

// A container is tldraw's own "frame" shape with `meta.containerId`, the way a line is its arrow
// with `meta.lineId`. Keeping the type "frame" matters: tldraw 4.5 hard-codes how frames are
// selected, erased and resized to that type. The name and settings live in the shared store.

export const CONTAINER = "frame";
export const HEADER_H = 44;
export const CONTAINER_W = 572;
export const CONTAINER_H = 348;
export const CONTAINER_PAD = 16;

/** The container whose name is being typed. Double-click its header or press Enter to start. */
export const renaming = atom<TLShapeId | null>("renaming container", null);

export const isCollapsed = (shape: TLShape) => shape.meta.collapsed === true;

/** A container, or a group with one somewhere inside. Neither may go into a container. */
export function holdsContainer(editor: Editor, shape: TLShape): boolean {
  if (shape.type === CONTAINER) return true;
  return editor.getSortedChildIdsForParent(shape.id).some((id) => {
    const child = editor.getShape(id);
    return child !== undefined && holdsContainer(editor, child);
  });
}

export class ContainerShapeUtil extends FrameShapeUtil {
  override getDefaultProps(): TLFrameShape["props"] {
    return { ...super.getDefaultProps(), w: CONTAINER_W, h: CONTAINER_H };
  }

  // Not tldraw's own editing: that also starts on a single click of a selected frame's header,
  // and then swallows every shortcut. See `renaming`, and startContainerGestures in LabCanvas.
  override canEdit() {
    return false;
  }

  // The base class declares this without parameters; tldraw still passes the shape.
  override canResize(shape?: TLFrameShape) {
    return !shape || !isCollapsed(shape);
  }

  override hideRotateHandle() {
    return true;
  }

  override getAriaDescriptor(shape: TLFrameShape) {
    const container = useDraftStore.getState().containers[String(shape.meta.containerId)];
    return container ? `Container, ${container.name}` : "Container";
  }

  override getText(shape: TLFrameShape) {
    return useDraftStore.getState().containers[String(shape.meta.containerId)]?.name;
  }

  /**
   * The header is what you grab; the body is hollow, so you can draw and select inside it. tldraw
   * only lets you grab a frame by its edge or a "label", so the header is made of labels. Two of
   * them, because with exactly one it would start editing on a single click.
   */
  override getGeometry(shape: TLFrameShape) {
    const { w, h } = shape.props;
    const half = { width: w / 2, height: Math.min(HEADER_H, h), isFilled: true, isLabel: true };
    return new Group2d({
      children: [
        new Rectangle2d({ width: w, height: h, isFilled: false }),
        new Rectangle2d(half),
        new Rectangle2d({ ...half, x: w / 2 }),
      ],
    });
  }

  override getClipPath(shape: TLFrameShape) {
    const { w, h } = shape.props;
    return [new Vec(0, 0), new Vec(w, 0), new Vec(w, h), new Vec(0, h)];
  }

  /** Ink belongs to the container it starts in, but may run out over everything else. */
  override shouldClipChild(child: TLShape) {
    return child.type !== "draw" && child.type !== "highlight" && child.type !== "arrow";
  }

  override canReceiveNewChildrenOfType(shape: TLShape, type?: TLShape["type"]) {
    return !shape.isLocked && !isCollapsed(shape) && type !== CONTAINER;
  }

  override onDragShapesIn(shape: TLFrameShape, dragging: TLShape[], info: TLDragShapesOverInfo) {
    if (isCollapsed(shape)) return;
    const allowed = dragging.filter((s) => !holdsContainer(this.editor, s));
    if (allowed.length > 0) super.onDragShapesIn(shape, allowed, info);
  }

  override component(shape: TLFrameShape) {
    return (
      <HTMLContainer style={{ width: shape.props.w, height: shape.props.h }}>
        <ContainerView shape={shape} />
      </HTMLContainer>
    );
  }
}

/** Drawing a box takes in whatever is loose inside it, but never another container. */
export class ContainerTool extends FrameShapeTool {
  override onCreate(shape: TLShape | null) {
    if (!shape) return;
    const { editor } = this;
    const bounds = editor.getShapePageBounds(shape);
    const inside = editor.getSortedChildIdsForParent(shape.parentId).filter((id) => {
      const other = editor.getShape(id);
      const box = editor.getShapePageBounds(id);
      return id !== shape.id && other && !other.isLocked && box && bounds?.contains(box) && !holdsContainer(editor, other);
    });
    editor.sendToBack([shape.id]);
    editor.reparentShapes(inside, shape.id);
    editor.setCurrentTool("select.idle");
  }
}

function ContainerView({ shape }: { shape: TLFrameShape }) {
  const editor = useEditor();
  const isRenaming = useValue("is renaming", () => renaming.get() === shape.id, [shape.id]);
  const isSelected = useValue("is selected", () => editor.getOnlySelectedShapeId() === shape.id, [editor, shape.id]);
  const reading = useReadings().get(String(shape.meta.containerId));
  if (!reading) return <div className="container-box" />;

  const { container, resolved, problems, status } = reading;
  const collapsed = isCollapsed(shape);
  const text = statusText(reading);
  return (
    <div className={`container-box${status === "read" ? "" : " container-off"}`}>
      <header className="container-head">
        {isRenaming ? (
          <NameField
            name={container.name}
            onDone={(name) => {
              if (name && name !== container.name) changeContainer(editor, shape.id, { name });
              renaming.set(null);
              editor.getContainer().focus();
            }}
          />
        ) : (
          <span className="container-name">{container.name}</span>
        )}
        {resolved.inherited.length > 0 && <Inherited champions={resolved.inherited.map((t) => t.champion)} />}
        <span className="container-summary" title={text}>
          {text}
        </span>
        <span
          className="container-buttons"
          onPointerDown={stopEventPropagation}
          onDoubleClick={stopEventPropagation}
          onClick={() => editor.getContainer().focus()} // or shortcuts would stop working
        >
          {status === "read" && problems.length > 0 && (
            <button
              type="button"
              className="container-check"
              onClick={() => {
                editor.select(shape.id);
                useDraftStore.getState().setTab("reading");
              }}
            >
              {problems.length} to check
            </button>
          )}
          {isSelected && status === "read" && (
            <button
              type="button"
              className="container-use"
              onClick={() => {
                useDraftStore.getState().setTab("reading");
                useNav.getState().askPromote(container.id);
              }}
            >
              Use for a game
            </button>
          )}
          {(isSelected || !container.enabled) && (
            <button type="button" onClick={() => changeContainer(editor, shape.id, { enabled: !container.enabled })}>
              {container.enabled ? "Turn off" : "Turn on"}
            </button>
          )}
          <button type="button" aria-expanded={!collapsed} onClick={() => setCollapsed(editor, shape.id, !collapsed)}>
            {collapsed ? "Open" : "Collapse"}
          </button>
        </span>
      </header>
    </div>
  );
}

const INHERITED_SHOWN = 5;

/** What this container starts from, small and faded, so it's clear the draft isn't only what's inside. */
function Inherited({ champions }: { champions: string[] }) {
  useChampions((s) => s.status); // re-render when icons arrive
  return (
    <span className="container-inherited" title={`Continues with ${champions.join(", ")}`}>
      {champions.slice(0, INHERITED_SHOWN).map((name) => {
        const icon = iconFor(name);
        return icon ? <img key={name} src={icon} alt={name} draggable={false} /> : <span key={name}>{name.slice(0, 2)}</span>;
      })}
      {champions.length > INHERITED_SHOWN && ` +${champions.length - INHERITED_SHOWN}`}
    </span>
  );
}

function NameField({ name, onDone }: { name: string; onDone: (name: string) => void }) {
  const [value, setValue] = useState(name);
  const done = useRef(false); // Enter and Escape also blur the field
  const finish = (next: string) => {
    if (done.current) return;
    done.current = true;
    onDone(next);
  };
  return (
    <input
      className="container-name-field"
      aria-label="Container name"
      value={value}
      autoFocus
      onFocus={(e) => e.target.select()}
      onChange={(e) => setValue(e.target.value)}
      onPointerDown={stopEventPropagation}
      onBlur={() => finish(value.trim())}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Enter") finish(value.trim());
        if (e.key === "Escape") finish(name);
      }}
    />
  );
}
