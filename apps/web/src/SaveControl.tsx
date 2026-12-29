import { useEffect, useRef, useState } from "react";
import { useNav } from "./nav";
import { exportAll, importAll } from "./planner/backup";
import { isShare, readPack } from "./share/pack";
import { useDraftStore } from "./store/draftStore";
import { type BackupMeta, backupDue, changedSinceBackup, loadSaveMeta, requestPersistence, useSaveStatus } from "./store/saveStatus";

// The header's save line and the one place for backups. Work saves to this browser on every
// change; a backup file is the copy that survives clearing the browser or changing computers.

const time = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

function when(ms: number, now: number): string {
  const d = new Date(ms);
  if (d.toDateString() === new Date(now).toDateString()) return `today at ${time(ms)}`;
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

export function SaveControl() {
  const { state, savedAt, meta } = useSaveStatus();
  const hasWork = useDraftStore(selectHasWork);
  const due = state === "failed" || backupDue(meta, hasWork, Date.now());

  useEffect(() => void loadSaveMeta(), []);

  // A failed save means the work exists only in this tab: ask before it's closed.
  useEffect(() => {
    if (state !== "failed") return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [state]);

  return (
    <div className="save-control">
      <span role="status">
        {state === "failed" ? (
          <span className="save-status save-failed">Not saved</span>
        ) : state === "saved" && hasWork ? (
          <span className="save-status" title={savedAt ? `Saved in this browser at ${time(savedAt)}` : "Saved in this browser"}>
            Saved
          </span>
        ) : null}
      </span>
      <button type="button" className={`panel-button save-button${due ? " save-due" : ""}`} popoverTarget="backup-panel">
        Back up
      </button>
      <BackupPanel hasWork={hasWork} />
    </div>
  );
}

const selectHasWork = (s: ReturnType<typeof useDraftStore.getState>) =>
  Object.keys(s.containers).length > 0 || Object.keys(s.tokens).length > 0 || Object.keys(s.seriesPlans).length > 0;

function backupLine(meta: BackupMeta, hasWork: boolean, now: number): string {
  if (!hasWork) return "Nothing to back up yet.";
  if (meta.exportedAt === undefined) return "No backup yet.";
  return changedSinceBackup(meta) ? `Last backup ${when(meta.exportedAt, now)}. You've changed things since.` : `Backed up ${when(meta.exportedAt, now)}. Nothing has changed since.`;
}

function BackupPanel({ hasWork }: { hasWork: boolean }) {
  const { state, savedAt, error, persisted, meta } = useSaveStatus();
  const fileRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const open = async (file: File) => {
    try {
      const text = await file.text();
      // A share file opens read-only, like a share link; anything else is a full backup.
      const parsed: unknown = JSON.parse(text);
      if (isShare(parsed)) {
        useNav.getState().openShared(readPack(parsed));
      } else {
        if (hasWork && !window.confirm("Opening a backup replaces everything in the Lab and the Planner. Continue?")) return;
        requestPersistence();
        importAll(text);
      }
      setImportError(null);
      panelRef.current?.hidePopover();
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "That file couldn't be read.");
    }
  };

  return (
    <div id="backup-panel" ref={panelRef} popover="auto" className="backup-panel" aria-label="Back up your work">
      <h2 className="card-title">Your work</h2>
      {state === "failed" ? (
        <p className="save-failed-text">
          <b>Not saved.</b> {error} Your work is still in this tab. Download a backup before closing it.
        </p>
      ) : (
        <p>Saved in this browser{savedAt ? ` at ${time(savedAt)}` : ""}. Every change is kept as you go.</p>
      )}
      <p>{backupLine(meta, hasWork, Date.now())}</p>
      <p className="panel-hint">
        {persisted
          ? "This browser keeps the saved work until its site data is cleared."
          : "A browser can clear saved work when space runs low, and Safari can clear it after a week without a visit. The backup file is the safe copy."}{" "}
        A backup holds everything: the Lab, series, game plans, notes and tag edits. Open it on another computer to carry on there.
      </p>
      <div className="panel-actions-inline">
        <button
          type="button"
          className="panel-button panel-button-strong"
          disabled={!hasWork}
          onClick={() => {
            requestPersistence();
            exportAll();
          }}
        >
          Download backup
        </button>
        <button type="button" className="panel-button" onClick={() => fileRef.current?.click()}>
          Open a file
        </button>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        hidden
        aria-label="Open a DraftGraph file"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void open(file);
        }}
      />
      {importError && <p className="field-note">{importError}</p>}
    </div>
  );
}
