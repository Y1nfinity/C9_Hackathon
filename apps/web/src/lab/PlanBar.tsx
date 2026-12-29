import { useEffect, useRef, useState } from "react";
import { type TLPageId, useEditor, useValue } from "tldraw";
import { wasDismissed } from "../FirstRun";
import { useNav } from "../nav";
import { useDraftStore } from "../store/draftStore";
import { createPlan, deletePlan, duplicatePlan, listPlans, planIsEmpty, renamePlan, tidyPlanNames } from "./plans";
import { addExamplePlan, addTutorialPlan, openTutorial } from "./starters";

// Top left of the canvas: which board is open, a menu to switch or manage boards, and New board.

const count = (n: number) => (n === 0 ? "empty" : n === 1 ? "1 container" : `${n} containers`);

export function PlanBar() {
  const editor = useEditor();
  // As a string, so dragging shapes (which recomputes this) only re-renders when a plan changes.
  const plans = JSON.parse(useValue("plans", () => JSON.stringify(listPlans(editor)), [editor])) as ReturnType<typeof listPlans>;
  const currentId = useValue("current plan", () => editor.getCurrentPageId(), [editor]);
  const current = plans.find((p) => p.id === currentId);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => tidyPlanNames(editor), [editor]);

  const close = () => menuRef.current?.hidePopover();
  const open = (id: TLPageId) => {
    editor.setCurrentPage(id);
    close();
  };

  return (
    <div className="plan-bar" onPointerDown={(e) => e.stopPropagation()}>
      <button type="button" className="plan-current" popoverTarget="plan-menu" aria-label={`Board: ${current?.name ?? ""}. Switch or manage boards`}>
        <span className="plan-current-name">{current?.name}</span>
        <span aria-hidden="true" className="plan-caret">
          ▾
        </span>
      </button>
      <button type="button" className="panel-button" onClick={() => createPlan(editor)}>
        New board
      </button>
      <div id="plan-menu" ref={menuRef} popover="auto" className="plan-menu" aria-label="Boards" onPointerDown={(e) => e.stopPropagation()}>
        <h2 className="list-title">Boards</h2>
        <ul className="plan-list">
          {plans.map((p) => (
            <li key={p.id}>
              <button type="button" aria-current={p.id === currentId} onClick={() => open(p.id)}>
                <b>{p.name}</b>
                <span>{count(p.containers)}</span>
              </button>
            </li>
          ))}
        </ul>
        {current && <ThisPlan key={current.id} id={current.id} name={current.name} containers={current.containers} only={plans.length === 1} onDone={close} />}
        <Starters onPick={close} />
      </div>
    </div>
  );
}

function Starters({ onPick }: { onPick: () => void }) {
  const editor = useEditor();
  return (
    <div className="plan-starters">
      <p className="list-title">Start a board from</p>
      <div className="panel-actions-inline">
        <button
          type="button"
          className="panel-button"
          onClick={() => {
            onPick();
            void addExamplePlan(editor);
          }}
        >
          The worked example
        </button>
        <button
          type="button"
          className="panel-button"
          onClick={() => {
            onPick();
            addTutorialPlan(editor);
          }}
        >
          The tutorial
        </button>
      </div>
    </div>
  );
}

function ThisPlan({ id, name, containers, only, onDone }: { id: TLPageId; name: string; containers: number; only: boolean; onDone: () => void }) {
  const editor = useEditor();
  const [draft, setDraft] = useState(name);
  // Follow the name when a starter or undo changes it.
  useEffect(() => setDraft(name), [name]);
  const commit = () => {
    renamePlan(editor, id, draft);
    setDraft(editor.getPage(id)?.name ?? draft);
  };
  return (
    <div className="plan-this">
      <label className="field">
        <span>This board's name</span>
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
            if (e.key === "Escape") setDraft(name);
          }}
        />
      </label>
      <div className="panel-actions-inline">
        <button
          type="button"
          className="link"
          onClick={() => {
            duplicatePlan(editor, id);
            onDone();
          }}
        >
          Duplicate
        </button>
        {!only && (
          <button
            type="button"
            className="link link-danger"
            onClick={() => {
              const what = containers === 0 ? "" : ` and its ${count(containers)}`;
              if (!window.confirm(`Delete the board "${name}"${what}? Undo (Ctrl+Z) brings it back. Game plans in the Planner stay.`)) return;
              deletePlan(editor, id);
              onDone();
            }}
          >
            Delete board
          </button>
        )}
      </div>
    </div>
  );
}

/** Shown on an empty plan, so a blank canvas always says how to start. */
export function EmptyPlan() {
  const editor = useEditor();
  const empty = useValue("plan is empty", () => planIsEmpty(editor), [editor]);
  // The first-run offer covers a brand-new Lab; this card is for every empty plan after that.
  const anyWork = useDraftStore((s) => Object.keys(s.containers).length > 0 || Object.keys(s.seriesPlans).length > 0);
  const firstRunClosed = useNav((s) => s.firstRunClosed);
  if (!empty || (!anyWork && !firstRunClosed && !wasDismissed())) return null;

  return (
    <div className="empty-plan" role="region" aria-label="Empty board" onPointerDown={(e) => e.stopPropagation()}>
      <h2>An empty board</h2>
      <p>
        Drag a champion from the list on the right onto the canvas. Then press <kbd>C</kbd> and drag around it to make a container: each container is read as one draft.
      </p>
      <div className="panel-actions-inline">
        <button type="button" className="panel-button panel-button-strong" onClick={() => openTutorial(editor)}>
          Show me how
        </button>
        <button type="button" className="panel-button" onClick={() => void addExamplePlan(editor, true)}>
          Add the worked example
        </button>
        <button type="button" className="link" onClick={() => useNav.getState().go("scouting")}>
          Or start from a team's scouting page
        </button>
      </div>
    </div>
  );
}
