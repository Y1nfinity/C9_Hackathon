import type { SeriesGamePlan, SeriesPlan } from "@c9/model";
import { labEditor, useNav } from "../nav";
import { useDraftStore } from "../store/draftStore";
import { TEMPLATES, layOutTemplate } from "./templates";

/** The game's playbook in brief, or how to get one. */
export function PlaybookCard({ plan, game, onOpen }: { plan: SeriesPlan; game: SeriesGamePlan; onOpen: () => void }) {
  const playbooks = useDraftStore((s) => s.playbooks);
  const containers = useDraftStore((s) => s.containers);
  const lines = useDraftStore((s) => s.lines);
  const deletePlaybook = useDraftStore((s) => s.deletePlaybook);
  const playbook = game.playbookId ? playbooks[game.playbookId] : undefined;

  if (playbook) {
    const root = containers[playbook.rootContainerId];
    const variations = Object.values(lines).filter((l) => !l.removed && l.fromId === playbook.rootContainerId).length;
    return (
      <section className="card" aria-labelledby="playbook-title">
        <h3 id="playbook-title" className="card-title">
          Playbook: {playbook.name}
        </h3>
        {!root || root.removed ? (
          <p className="panel-warn">Its opening container was deleted in the Lab. Undo there to bring it back, or promote another.</p>
        ) : (
          <p className="panel-hint">
            Opens from {root.name}, with {variations} {variations === 1 ? "variation" : "variations"} from there. It reads the Lab live: change an arrow there and the plan follows.
          </p>
        )}
        <div className="panel-actions-inline">
          <button type="button" className="panel-button" onClick={onOpen} disabled={!root || Boolean(root.removed)}>
            Open playbook
          </button>
          {root && !root.removed && (
            <button type="button" className="panel-button" onClick={() => useNav.getState().showInLab(root.id)}>
              Show in Lab
            </button>
          )}
          <button
            type="button"
            className="panel-button panel-button-quiet"
            onClick={() => window.confirm("Remove this playbook from the game? The Lab containers stay.") && deletePlaybook(playbook.id)}
          >
            Remove
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="card" aria-labelledby="playbook-title">
      <h3 id="playbook-title" className="card-title">
        Playbook
      </h3>
      <p className="panel-hint">
        Sketch the draft in the Lab, select the opening container and choose Promote. Or start from a shape below: it lays out empty containers in the Lab for you to fill.
      </p>
      <div className="templates">
        {TEMPLATES.map((t) => (
          <button
            key={t.id}
            type="button"
            className="template"
            onClick={() => {
              const editor = labEditor();
              if (editor) layOutTemplate(editor, t, plan, game);
            }}
          >
            <b>{t.name}</b>
            <span>{t.about}</span>
          </button>
        ))}
      </div>
      <button type="button" className="link" onClick={() => useNav.getState().go("lab")}>
        Go to the Lab
      </button>
    </section>
  );
}
