import { beforeEach, describe, expect, it, vi } from "vitest";

const idb = new Map<string, unknown>();
vi.mock("idb-keyval", () => ({
  get: vi.fn(async (k: string) => idb.get(k)),
  set: vi.fn(async (k: string, v: unknown) => void idb.set(k, v)),
  del: vi.fn(async (k: string) => void idb.delete(k)),
}));

const DAY = 24 * 60 * 60 * 1000;

describe("backup rules", () => {
  it("records only the first change after a backup", async () => {
    const { afterSave } = await import("./saveStatus");
    const fresh = afterSave({}, 100);
    expect(fresh).toEqual({ changedAt: 100 });
    expect(afterSave(fresh, 200)).toBe(fresh); // still stale since 100: nothing to write
    const backedUp = { exportedAt: 300, changedAt: 100 };
    expect(afterSave(backedUp, 400)).toEqual({
      exportedAt: 300,
      changedAt: 400,
    });
  });

  it("is due two days after the first unsaved-to-file change, and only with work", async () => {
    const { backupDue, changedSinceBackup } = await import("./saveStatus");
    expect(changedSinceBackup({ exportedAt: 10 })).toBe(false);
    expect(changedSinceBackup({ exportedAt: 10, changedAt: 20 })).toBe(true);
    expect(backupDue({ changedAt: 0 }, true, 2 * DAY - 1)).toBe(false);
    expect(backupDue({ changedAt: 0 }, true, 2 * DAY)).toBe(true);
    expect(backupDue({ changedAt: 0 }, false, 5 * DAY)).toBe(false);
    expect(backupDue({ exportedAt: 5, changedAt: 0 }, true, 5 * DAY)).toBe(false); // backed up after the change
  });

  it("explains a failed save in plain words", async () => {
    const { saveErrorText } = await import("./saveStatus");
    expect(saveErrorText(new DOMException("full", "QuotaExceededError"))).toMatch(/out of space/);
    expect(saveErrorText(new DOMException("no", "InvalidStateError"))).toMatch(/Private windows/);
    expect(saveErrorText("weird")).toBe("The browser refused to save.");
  });
});

describe("save status", () => {
  beforeEach(() => {
    idb.clear();
    vi.resetModules();
  });

  it("holds a save made before the backup times load, without losing the last backup", async () => {
    idb.set("draftgraph-backup", { exportedAt: 1000 });
    const s = await import("./saveStatus");
    s.noteSaved(2000); // the canvas sync can save before the meta is read
    await s.loadSaveMeta();
    expect(s.useSaveStatus.getState().meta).toEqual({
      exportedAt: 1000,
      changedAt: 2000,
    });
    expect(idb.get("draftgraph-backup")).toEqual({
      exportedAt: 1000,
      changedAt: 2000,
    });
  });

  it("goes saved, failed, then saved again on the next good write", async () => {
    const s = await import("./saveStatus");
    await s.loadSaveMeta();
    vi.spyOn(console, "error").mockImplementation(() => {});
    s.noteSaved(10);
    expect(s.useSaveStatus.getState()).toMatchObject({
      state: "saved",
      savedAt: 10,
    });
    s.noteFailed(new DOMException("full", "QuotaExceededError"));
    expect(s.useSaveStatus.getState()).toMatchObject({
      state: "failed",
      error: expect.stringMatching(/out of space/),
    });
    s.noteSaved(20);
    expect(s.useSaveStatus.getState()).toMatchObject({
      state: "saved",
      savedAt: 20,
      error: null,
    });
  });

  it("a backup clears the stale mark", async () => {
    const s = await import("./saveStatus");
    await s.loadSaveMeta();
    s.noteSaved(10);
    s.noteExported(50);
    expect(s.useSaveStatus.getState().meta).toEqual({ exportedAt: 50 });
    expect(s.changedSinceBackup(s.useSaveStatus.getState().meta)).toBe(false);
  });
});

describe("draft store saving", () => {
  beforeEach(() => {
    idb.clear();
    vi.resetModules();
  });

  it("reports a failed write and saves again on the next change", async () => {
    const keyval = await import("idb-keyval");
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { useDraftStore } = await import("./draftStore");
    const { useSaveStatus } = await import("./saveStatus");
    await useDraftStore.persist.rehydrate();

    vi.mocked(keyval.set).mockRejectedValueOnce(new DOMException("full", "QuotaExceededError"));
    useDraftStore.getState().setScoutNote("t1", "Likes Orianna");
    await vi.waitFor(() => expect(useSaveStatus.getState().state).toBe("failed"));

    useDraftStore.getState().setScoutNote("t1", "Likes Orianna first");
    await vi.waitFor(() => expect(useSaveStatus.getState().state).toBe("saved"));
    expect(String(idb.get("draftgraph-store"))).toContain("Likes Orianna first");
  });
});
