import type { Box } from "./layout";

// Which icons a pen stroke runs over.

interface Point {
  x: number;
  y: number;
}

/** Points along a line, close enough together that none can jump over an icon. */
function walk(points: readonly Point[], gap: number): Point[] {
  return points.flatMap((p, i) => {
    const from = points[i - 1];
    if (!from) return [p];
    const steps = Math.max(1, Math.ceil(Math.hypot(p.x - from.x, p.y - from.y) / gap));
    return Array.from({ length: steps }, (_, s) => ({
      x: from.x + ((p.x - from.x) * (s + 1)) / steps,
      y: from.y + ((p.y - from.y) * (s + 1)) / steps,
    }));
  });
}

/** Ids of the boxes a stroke touches, in the order it reaches them. */
export function touchedBy(stroke: readonly Point[], boxes: readonly (Box & { id: string })[]): string[] {
  const touched = new Set<string>();
  for (const p of walk(stroke, 10)) {
    for (const b of boxes) if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) touched.add(b.id);
  }
  return [...touched];
}
