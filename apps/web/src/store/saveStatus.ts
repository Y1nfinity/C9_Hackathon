import { get, set } from "idb-keyval";
import { create } from "zustand";

// Whether the coach's work is safe: the browser save (IndexedDB), whether the browser has agreed
// to keep it, and how long it's been since a backup file. Nothing here is part of the plan, so it
// stays out of the main store and out of export files.

const META_KEY = "draftgraph-backup";

/** A backup is suggested once work has gone this long without one. */
export const BACKUP_DUE_MS = 2 * 24 * 60 * 60 * 1000;

export interface BackupMeta {
  /** When the coach last downloaded a backup. */
  exportedAt?: number;
  /** The first save after that backup (or ever, if none): when the backup started going stale. */
  changedAt?: number;
}

export type SaveState = "loading" | "saved" | "failed";

interface SaveStatus {
  state: SaveState;
  /** The last save this tab saw, its own or another tab's. Null until something is saved. */
  savedAt: number | null;
  error: string | null;
  /** navigator.storage.persisted(): null where the browser doesn't say. */
  persisted: boolean | null;
  meta: BackupMeta;
}

export const useSaveStatus = create<SaveStatus>(() => ({
  state: "loading",
  savedAt: null,
  error: null,
  persisted: null,
  meta: {},
}));

/** The meta after a save. Only the first save since a backup changes it, so most saves write nothing. */
export function afterSave(meta: BackupMeta, now: number): BackupMeta {
  const stale = meta.changedAt !== undefined && (meta.exportedAt === undefined || meta.changedAt > meta.exportedAt);
  return stale ? meta : { ...meta, changedAt: now };
}

export function changedSinceBackup(meta: BackupMeta): boolean {
  return meta.changedAt !== undefined && (meta.exportedAt === undefined || meta.changedAt > meta.exportedAt);
}

export function backupDue(meta: BackupMeta, hasWork: boolean, now: number): boolean {
  return hasWork && changedSinceBackup(meta) && now - (meta.changedAt ?? now) >= BACKUP_DUE_MS;
}

/** A readable reason for a failed browser save. */
export function saveErrorText(err: unknown): string {
  const name = err instanceof Error || (typeof err === "object" && err !== null && "name" in err) ? String((err as { name: unknown }).name) : "";
  if (name === "QuotaExceededError") return "The browser has run out of space for this site.";
  if (name === "InvalidStateError" || name === "SecurityError") return "The browser won't let this site save. Private windows often do this.";
  return "The browser refused to save.";
}

// The backup times only drive the reminder, so failing to read or write them is logged and skipped:
// it must never stop the work itself from saving.
async function writeMeta(meta: BackupMeta) {
  try {
    await set(META_KEY, meta);
  } catch (err) {
    console.warn("Couldn't record the backup time.", err);
  }
}

// Saves can land before the backup times are read (the canvas syncs on load); hold the first
// one until they are, or it would overwrite the last backup time.
let metaReady = false;
let pendingChange: number | null = null;

/** Read the backup times (another tab may have changed them) and whether storage is kept. */
export async function loadSaveMeta(): Promise<void> {
  try {
    let meta = (await get<BackupMeta>(META_KEY)) ?? {};
    if (pendingChange !== null) {
      const next = afterSave(meta, pendingChange);
      if (next !== meta) void writeMeta(next);
      meta = next;
      pendingChange = null;
    }
    useSaveStatus.setState({ meta });
  } catch (err) {
    console.warn("Couldn't read the backup time.", err);
  }
  metaReady = true;
  try {
    const persisted = (await navigator.storage?.persisted?.()) ?? null;
    useSaveStatus.setState({ persisted });
  } catch (err) {
    console.warn("The browser wouldn't say whether it keeps this site's data.", err);
  }
}

export function noteLoaded(): void {
  if (useSaveStatus.getState().state === "loading") useSaveStatus.setState({ state: "saved" });
}

export function noteSaved(now = Date.now()): void {
  if (!metaReady) {
    pendingChange ??= now;
    useSaveStatus.setState({ state: "saved", savedAt: now, error: null });
    return;
  }
  const { meta } = useSaveStatus.getState();
  const next = afterSave(meta, now);
  useSaveStatus.setState({
    state: "saved",
    savedAt: now,
    error: null,
    meta: next,
  });
  if (next !== meta) void writeMeta(next);
}

/** Another tab saved: it has already updated the backup times, so just re-read them. */
export function noteSavedElsewhere(now = Date.now()): void {
  useSaveStatus.setState({ state: "saved", savedAt: now, error: null });
  void loadSaveMeta();
}

export function noteFailed(err: unknown): void {
  console.error("DraftGraph couldn't save to this browser.", err);
  useSaveStatus.setState({ state: "failed", error: saveErrorText(err) });
}

export function noteExported(now = Date.now()): void {
  const meta: BackupMeta = { exportedAt: now };
  useSaveStatus.setState({ meta });
  void writeMeta(meta);
}

let asked = false;

/**
 * Ask the browser not to clear this site's data when space runs low. Call from a click: Firefox
 * shows a prompt, Chrome and Edge decide quietly, Safari may only grant it to an installed app.
 */
export function requestPersistence(): void {
  if (asked || useSaveStatus.getState().persisted) return;
  asked = true;
  navigator.storage
    ?.persist?.()
    .then((persisted) => useSaveStatus.setState({ persisted }))
    .catch((err: unknown) => console.warn("Couldn't ask the browser to keep this site's data.", err));
}
