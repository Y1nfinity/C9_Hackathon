// Finding room for things on the canvas. Positions are only for tidiness: they mean nothing.

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** The first free cell, reading left to right and then down, in a column `width` wide. */
export function freeCell(taken: readonly Box[], from: { x: number; y: number }, width: number, cell: { w: number; h: number }): Box {
  const columns = Math.max(1, Math.floor(width / cell.w));
  for (let i = 0; ; i += 1) {
    const box = { x: from.x + (i % columns) * cell.w, y: from.y + Math.floor(i / columns) * cell.h, ...cell };
    if (!taken.some((t) => overlaps(t, box))) return box;
  }
}

/** A clear place for something `size` big: right of `from`, or further down if that's taken. */
export function besides(from: Box, taken: readonly Box[], size: { w: number; h: number }, gap = 130): { x: number; y: number } {
  const x = from.x + from.w + gap;
  let y = from.y;
  for (;;) {
    const hit = taken.find((t) => overlaps(t, { x: x - 20, y: y - 20, w: size.w + 40, h: size.h + 40 }));
    if (!hit) return { x, y };
    y = hit.y + hit.h + 41;
  }
}
