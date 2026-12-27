import type { Lockouts } from "@c9/model";
import { b64Vecs, createShapeId, type Editor, type TLFrameShape } from "tldraw";
import { useDraftStore } from "../store/draftStore";
import { type ContainerInput, continueFrom, createContainer, type TokenInput } from "./labActions";
import { CONTAINER_PAD, CONTAINER_W, HEADER_H } from "./shapes/ContainerShapeUtil";
import { TOKEN_CELL } from "./shapes/ChampionTokenShapeUtil";

// A worked example: Cloud9 preparing game 3 against Team Liquid under Full Fearless. The draft is
// made up, with champions that were common in the LCS window the stats come from.

const us = (champion: string, step?: number, more: Partial<TokenInput> = {}): TokenInput => ({ champion, by: "us", as: "pick", step, ...more });
const them = (champion: string, step?: number, more: Partial<TokenInput> = {}): TokenInput => ({ champion, by: "them", as: "pick", step, ...more });
const ban = (champion: string, by: "us" | "them", step: number): TokenInput => ({ champion, by, as: "ban", step });

const EARLIER_GAMES = ["Rumble", "Xin Zhao", "Ryze", "Varus", "Karma", "Gnar", "Naafiri", "Viktor", "Jhin", "Rakan"];
const locked: Lockouts = { us: EARLIER_GAMES, them: EARLIER_GAMES };

const OPENING: ContainerInput = {
  settings: {
    name: "Game 3 opening",
    note: "Take away the early jungle and see whether Orianna gets through.",
    ourSide: "blue",
    ourDrafter: "first",
    teams: { us: "47351", them: "47363" },
    lockedOut: locked,
  },
  rows: [[ban("Cassiopeia", "us", 1), ban("Nocturne", "us", 3), ban("Olaf", "us", 5)], [ban("Vi", "them", 2), ban("Akali", "them", 4)]],
};

const ORIANNA: ContainerInput = {
  settings: { name: "Orianna first", note: "They answer with Lucian and Milio. We still get to choose our bot lane." },
  rows: [
    [ban("Lee Sin", "them", 6), them("Lucian", 8, { role: "bot" }), them("Milio", 9, { role: "support" })],
    [us("Orianna", 7, { role: "mid" }), us("Yunara", 10, { as: "maybe" }), us("Lulu", 11, { as: "maybe" }), us("Ezreal", 10, { as: "maybe" }), us("Bard", 11, { as: "maybe", notes: ["only with Ezreal"] })],
  ],
};

const NO_ORIANNA: ContainerInput = {
  settings: { name: "Orianna is gone", note: "Then we take the bot lane ourselves." },
  rows: [
    [ban("Orianna", "them", 6), them("Syndra", 8, { role: "mid" }), them("Wukong", 9, { role: "jungle" })],
    [us("Lucian", 7, { role: "bot" }), us("Milio", 11, { role: "support" }), us("Jarvan IV", 10, { role: "jungle" })],
  ],
};

const DIVE: ContainerInput = {
  settings: { name: "Dive idea, unfinished" },
  rows: [[us("Jarvan IV", undefined, { role: "jungle" }), us("Galio", undefined, { role: "mid", notes: ["with any dash"] }), us("Nautilus", undefined, { role: "support" }), us("Pantheon", undefined, { role: "jungle" }), { champion: "Kalista" }]],
};

/** A slightly wobbly yellow line between two icons, given as [row, column]. */
function ink(editor: Editor, container: TLFrameShape, from: [number, number], to: [number, number]) {
  const at = ([row, column]: [number, number]) => ({ x: CONTAINER_PAD + column * TOKEN_CELL.w + 48, y: HEADER_H + 12 + row * TOKEN_CELL.h + 34 });
  const a = at(from);
  const b = at(to);
  const points = Array.from({ length: 13 }, (_, i) => ({ x: ((b.x - a.x) * i) / 12, y: ((b.y - a.y) * i) / 12 + Math.sin(i * 1.3) * 3, z: 0.5 }));
  editor.createShape({
    id: createShapeId(),
    type: "draw",
    parentId: container.id,
    ...a,
    props: { color: "yellow", size: "l", isComplete: true, segments: [{ type: "free", path: b64Vecs.encodePoints(points) }] },
  });
}

/** Draw the example containers right of whatever is on the page. Returns them, or [] if drawing failed. */
export function loadExample(editor: Editor): TLFrameShape[] {
  const page = editor.getCurrentPageBounds();
  const x = page ? page.maxX + 200 : 0;
  const y = page ? page.y : 0;
  const right = x + CONTAINER_W + 260;

  editor.markHistoryStoppingPoint("add example");
  const opening = createContainer(editor, OPENING, { x, y: y + 210 });
  const orianna = createContainer(editor, ORIANNA, { x: right, y });
  const gone = createContainer(editor, NO_ORIANNA, { x: right, y: y + 450 });
  const dive = createContainer(editor, DIVE, { x, y: y + 640 });
  if (!opening || !orianna || !gone || !dive) return [];
  continueFrom(editor, opening, orianna, { kind: "open-at", champion: "Orianna", step: 7 });
  continueFrom(editor, opening, gone, { kind: "banned", champion: "Orianna", by: "them" });
  ink(editor, orianna, [1, 1], [1, 2]);
  ink(editor, gone, [1, 0], [1, 1]);

  const { pieces, createPiece } = useDraftStore.getState();
  if (Object.keys(pieces).length === 0) {
    createPiece({ name: "Lucian + Milio", kind: "pairing", tokens: [us("Lucian", undefined, { role: "bot" }), us("Milio", undefined, { role: "support" })], note: "Answer with early pressure, or take one away." });
  }
  const made = [opening, orianna, gone, dive].map((s) => s.id);
  editor.select(...made);
  editor.zoomToSelection({ animation: { duration: 300 } });
  editor.selectNone();
  return [opening, orianna, gone, dive];
}
