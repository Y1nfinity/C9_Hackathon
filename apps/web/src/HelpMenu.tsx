import { useRef } from "react";
import { resetHints } from "./FirstUseHint";
import { addExamplePlan, openTutorial } from "./lab/starters";
import { labEditor, useNav } from "./nav";
import { setThemeChoice, type ThemeChoice, useThemeChoice } from "./theme";

const THEMES: { id: ThemeChoice; label: string }[] = [
  { id: "system", label: "System" },
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
];

// The header's ? menu: the way back to the hints, the tutorial and the worked example once the
// first-use offers are gone, plus the keys worth knowing.

export function HelpMenu() {
  const menu = useRef<HTMLDivElement>(null);
  const theme = useThemeChoice();
  const inLab = (then: (editor: NonNullable<ReturnType<typeof labEditor>>) => void) => {
    menu.current?.hidePopover();
    useNav.getState().go("lab");
    // The Lab mounts its editor on the next frame when it wasn't the open view.
    requestAnimationFrame(() => {
      const editor = labEditor();
      if (editor) then(editor);
    });
  };
  return (
    <>
      <button type="button" className="panel-button help-button" popoverTarget="help-menu" aria-label="Help and theme">
        ?
      </button>
      <div id="help-menu" ref={menu} popover="auto" className="backup-panel help-menu" aria-label="Help">
        <h2 className="card-title">Help</h2>
        <div className="help-actions">
          <button type="button" className="panel-button" onClick={() => inLab(openTutorial)}>
            Open the tutorial board
          </button>
          <button type="button" className="panel-button" onClick={() => inLab((editor) => void addExamplePlan(editor))}>
            Add the worked example
          </button>
          <button
            type="button"
            className="panel-button"
            onClick={() => {
              resetHints();
              menu.current?.hidePopover();
            }}
          >
            Show the hints again
          </button>
        </div>
        <fieldset className="theme-choice">
          <legend className="list-title">Theme</legend>
          {THEMES.map((t) => (
            <label key={t.id}>
              <input type="radio" name="theme" value={t.id} checked={theme === t.id} onChange={() => setThemeChoice(t.id)} />
              {t.label}
            </label>
          ))}
        </fieldset>
        <p className="list-title">Keys</p>
        <dl className="help-keys">
          <dt>
            <kbd>C</kbd>
          </dt>
          <dd>Container tool: drag around champions</dd>
          <dt>
            <kbd>U</kbd> <kbd>T</kbd>
          </dt>
          <dd>Ours or theirs, for the selected champions</dd>
          <dt>
            <kbd>P</kbd> <kbd>B</kbd> <kbd>M</kbd>
          </dt>
          <dd>Pick, ban or maybe</dd>
          <dt>
            <kbd>1</kbd> to <kbd>5</kbd>
          </dt>
          <dd>The pick or ban slot</dd>
          <dt>
            <kbd>A</kbd>
          </dt>
          <dd>Arrow: &quot;if this happens&quot; from one container to another</dd>
          <dt>
            <kbd>Enter</kbd> <kbd>Space</kbd> <kbd>Backspace</kbd>
          </dt>
          <dd>Live draft: enter, skip a ban, undo</dd>
        </dl>
      </div>
    </>
  );
}
