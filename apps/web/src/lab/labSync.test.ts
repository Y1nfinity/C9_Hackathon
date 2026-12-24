import type { Container, Line, Token } from "@c9/model";
import { describe, expect, it } from "vitest";
import type { LabRecords } from "../store/draftStore";
import { blankContainer, createLabMemory, dropRemoved, type LabMemory, type Placed, syncLab } from "./labSync";

const azir: Token = { id: "azir", champion: "Azir", containerId: null };
const vi: Token = { id: "vi", champion: "Vi", containerId: null };
const boxA: Container = blankContainer("A", "Experiment 1");
const boxB: Container = blankContainer("B", "Experiment 2");

const records = (r: Partial<LabRecords> = {}): LabRecords => ({ tokens: {}, containers: {}, lines: {}, ...r });
const placed = (p: Partial<Placed> = {}): Placed => ({ tokens: [], containers: [], arrows: [], ...p });
const token = (shapeId: string, tokenId: string, inShapeId: string | null = null, rev = "r0") => ({ shapeId, tokenId, rev, inShapeId });
const box = (shapeId: string, containerId?: string, rev = "c0") => ({ shapeId, rev, ...(containerId ? { containerId } : {}) });

/** A canvas and store that sync repeatedly, like the real thing. */
function lab(start: LabRecords, memory: LabMemory = createLabMemory()) {
  let now = start;
  let n = 0;
  return {
    memory,
    get records() {
      return now;
    },
    set: (next: LabRecords) => {
      now = next;
    },
    sync(p: Partial<Placed>) {
      const result = syncLab(placed(p), now, memory, () => `new${(n += 1)}`);
      now = { ...now, ...result.changes };
      return result;
    },
  };
}

describe("what sits where", () => {
  it("follows tokens in and out of containers", () => {
    const l = lab(records({ tokens: { azir }, containers: { A: boxA } }));
    l.sync({ tokens: [token("s1", "azir", "sA")], containers: [box("sA", "A")] });
    expect(l.records.tokens.azir?.containerId).toBe("A");
    l.sync({ tokens: [token("s1", "azir")], containers: [box("sA", "A")] });
    expect(l.records.tokens.azir?.containerId).toBeNull();
  });

  it("changes nothing when nothing changed, so moving an icon around never touches its reading", () => {
    const l = lab(records({ tokens: { azir: { ...azir, containerId: "A" } }, containers: { A: boxA } }));
    const canvas = { tokens: [token("s1", "azir", "sA")], containers: [box("sA", "A")] };
    expect(l.sync(canvas)).toEqual({ changes: {}, relink: [] });
    expect(l.sync(canvas)).toEqual({ changes: {}, relink: [] });
  });

  it("gives a newly drawn container a record and a name that isn't taken", () => {
    const l = lab(records({ containers: { B: boxB } }));
    const { relink } = l.sync({ containers: [box("sB", "B"), box("s-new")] });
    expect(relink).toEqual([{ shapeId: "s-new", kind: "container", id: "new1" }]);
    expect(l.records.containers.new1).toEqual({ id: "new1", name: "Experiment 3", enabled: true, lockedOut: { us: [], them: [] } });
  });
});

describe("copies", () => {
  it("gives a copied token its own record with the same labels", () => {
    const l = lab(records({ tokens: { azir: { ...azir, by: "us", as: "pick" } } }));
    l.sync({ tokens: [token("s1", "azir")] });
    const { relink } = l.sync({ tokens: [token("s-copy", "azir"), token("s1", "azir")] }); // the copy may come first
    expect(relink).toEqual([{ shapeId: "s-copy", kind: "token", id: "new1" }]);
    expect(l.records.tokens.new1).toEqual({ id: "new1", champion: "Azir", containerId: null, by: "us", as: "pick" });
  });

  it("copies a container with what's inside, and the two stay separate", () => {
    const l = lab(records({ tokens: { azir }, containers: { A: { ...boxA, note: "Plan A" } } }));
    l.sync({ tokens: [token("s1", "azir", "sA")], containers: [box("sA", "A")] });
    const canvas = {
      tokens: [token("s1", "azir", "sA"), token("s2", "azir", "sA2")],
      containers: [box("sA", "A"), box("sA2", "A")],
    };
    const ids = Object.fromEntries(l.sync(canvas).relink.map((r) => [r.kind, r.id]));
    const copy = l.records.tokens[ids.token ?? ""];
    expect(l.records.containers[ids.container ?? ""]?.note).toBe("Plan A");
    expect(copy?.containerId).toBe(ids.container);
    expect(l.records.tokens.azir?.containerId).toBe("A");
  });

  it("brings a cut token back when it's pasted", () => {
    const l = lab(records({ tokens: { azir: { ...azir, by: "us" } } }));
    l.sync({ tokens: [token("s1", "azir")] });
    l.sync({});
    const { relink } = l.sync({ tokens: [token("s-pasted", "azir")] });
    expect(relink).toEqual([]);
    expect(l.records.tokens.azir).toEqual({ ...azir, by: "us" });
  });
});

describe("delete and undo", () => {
  it("marks deleted things removed, and undo brings them back as they were", () => {
    const l = lab(records({ tokens: { azir, vi }, containers: { A: boxA } }));
    const canvas = { tokens: [token("s1", "azir", "sA"), token("s2", "vi")], containers: [box("sA", "A")] };
    l.sync(canvas);
    const before = l.records;
    l.sync({ tokens: [token("s2", "vi")] });
    expect(l.records.tokens.azir?.removed).toBe(true);
    expect(l.records.containers.A?.removed).toBe(true);
    expect(l.records.tokens.vi?.removed).toBeUndefined();
    l.sync(canvas);
    expect(l.records).toEqual(before);
  });

  it("follows undo and redo of a label through rev", () => {
    const l = lab(records({ tokens: { azir } }));
    l.sync({ tokens: [token("s1", "azir", null, "r0")] });
    // What labelSelected does: save both versions, then move the shape to the new rev.
    const labelled: Token = { ...azir, by: "us" };
    l.memory.snapshots.set("r0", azir).set("r1", labelled);
    l.memory.revOf.set("azir", "r1");
    l.set({ ...l.records, tokens: { azir: labelled } });

    l.sync({ tokens: [token("s1", "azir", null, "r1")] });
    expect(l.records.tokens.azir?.by).toBe("us");
    l.sync({ tokens: [token("s1", "azir", null, "r0")] }); // undo
    expect(l.records.tokens.azir?.by).toBeUndefined();
    l.sync({ tokens: [token("s1", "azir", null, "r1")] }); // redo
    expect(l.records.tokens.azir?.by).toBe("us");
  });

  it("undoing a label doesn't undo a later move", () => {
    const l = lab(records({ tokens: { azir }, containers: { A: boxA } }));
    l.memory.snapshots.set("r0", azir);
    l.memory.revOf.set("azir", "r1");
    l.sync({ tokens: [token("s1", "azir", "sA", "r0")], containers: [box("sA", "A")] });
    expect(l.records.tokens.azir).toEqual({ ...azir, containerId: "A" });
  });

  it("clears removed things on the next load only", () => {
    const gone = { ...azir, removed: true as const };
    expect(dropRemoved(records({ tokens: { azir: gone, vi }, containers: { A: boxA } }))).toEqual(
      records({ tokens: { vi }, containers: { A: boxA } }),
    );
  });

  it("leaves an icon alone when its data is missing", () => {
    const l = lab(records());
    expect(l.sync({ tokens: [token("s1", "lost")] })).toEqual({ changes: {}, relink: [] });
  });
});

describe("arrows between containers", () => {
  const boxes = [box("sA", "A"), box("sB", "B")];
  const start = records({ containers: { A: boxA, B: boxB } });
  const joined = { shapeId: "arrow", start: { container: "sA" }, end: { container: "sB" } };

  it("become lines once both ends are attached", () => {
    const l = lab(start);
    l.sync({ containers: boxes, arrows: [{ shapeId: "arrow", start: { container: "sA" } }] });
    expect(l.records.lines).toEqual({});
    const { relink } = l.sync({ containers: boxes, arrows: [joined] });
    expect(relink).toEqual([{ shapeId: "arrow", kind: "line", id: "new1" }]);
    expect(l.records.lines.new1).toEqual({ id: "new1", fromId: "A", toId: "B", trigger: { kind: "always" } });
  });

  it("stop counting while an end is loose, and keep their trigger for when it's back", () => {
    const line = { id: "l1", fromId: "A", toId: "B", trigger: { kind: "banned" as const, champion: "Azir" }, note: "Key line" };
    const l = lab({ ...start, lines: { l1: line } });
    l.sync({ containers: boxes, arrows: [{ shapeId: "arrow", lineId: "l1", start: { container: "sA" } }] });
    expect(l.records.lines.l1).toEqual({ ...line, removed: true });
    l.sync({ containers: boxes, arrows: [{ ...joined, lineId: "l1" }] });
    expect(l.records.lines.l1).toEqual(line);
  });

  it("don't count from a container to itself", () => {
    const l = lab(start);
    l.sync({ containers: boxes, arrows: [{ shapeId: "arrow", start: { container: "sA" }, end: { container: "sA" } }] });
    expect(l.records.lines).toEqual({});
  });

  it("stop counting when a container is deleted", () => {
    const l = lab(start);
    l.sync({ containers: boxes, arrows: [joined] });
    l.sync({ containers: [box("sA", "A")], arrows: [{ shapeId: "arrow", lineId: "new1", start: { container: "sA" } }] });
    expect(l.records.lines.new1?.removed).toBe(true);
  });

  it("point at the copies when containers are copied together with their arrow", () => {
    const l = lab(start);
    l.sync({ containers: boxes, arrows: [joined] });
    l.sync({
      containers: [...boxes, box("sA2", "A"), box("sB2", "B")],
      arrows: [
        { ...joined, lineId: "new1" },
        { shapeId: "arrow2", lineId: "new1", start: { container: "sA2" }, end: { container: "sB2" } },
      ],
    });
    const copy = Object.values(l.records.lines).find((line) => line.id !== "new1");
    expect(l.records.containers[copy?.fromId ?? ""]).toMatchObject({ id: copy?.fromId });
    expect(copy?.fromId).not.toBe("A");
    expect(copy?.toId).not.toBe("B");
    expect(l.records.lines.new1).toMatchObject({ fromId: "A", toId: "B" });
  });
});

describe("arrow undo", () => {
  it("brings back a line's trigger and note when undo or redo changes the arrow's rev", () => {
    const memory = createLabMemory();
    const before: Line = { id: "L", fromId: "A", toId: "B", trigger: { kind: "always" } };
    const after: Line = { ...before, trigger: { kind: "banned", champion: "Azir", by: "them" }, note: "Only game 2" };
    const boxes = [box("sa", "A"), box("sb", "B")];
    const arrow = (rev?: string) => ({ shapeId: "arr", lineId: "L", start: { container: "sa" }, end: { container: "sb" }, ...(rev ? { rev } : {}) });
    const run = (lines: Record<string, Line>, rev?: string) =>
      syncLab(placed({ containers: boxes, arrows: [arrow(rev)] }), records({ containers: { A: boxA, B: boxB }, lines }), memory, () => "x").changes.lines;

    expect(run({ L: before })).toBeUndefined(); // first sight: nothing to restore
    // changeLine saved both versions and put rev "r1" on the arrow
    memory.snapshots.set("base:L", before);
    memory.snapshots.set("r1", after);
    memory.revOf.set("L", "r1");
    expect(run({ L: after }, "r1")).toBeUndefined(); // in step
    expect(run({ L: after })?.L).toEqual(before); // undo: the arrow lost its rev
    expect(run({ L: before }, "r1")?.L).toEqual(after); // redo
  });
});
