// Pure canvas geometry for Flow arrows and annotation layout (no Figma dependency, tested).
export type Rect = { x: number; y: number; width: number; height: number };
export type Point = { x: number; y: number };

/**
 * Elbow route from frame A to frame B between the closest pair of sides (HANDOFF-03 §4.1).
 * The axis with the larger gap wins; overlapping frames get a straight centre-to-centre line.
 */
export function route(a: Rect, b: Rect): Point[] {
  const hGap = Math.max(b.x - (a.x + a.width), a.x - (b.x + b.width));
  const vGap = Math.max(b.y - (a.y + a.height), a.y - (b.y + b.height));
  const ac = { x: a.x + a.width / 2, y: a.y + a.height / 2 };
  const bc = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  if (hGap <= 0 && vGap <= 0) return [ac, bc];
  if (hGap >= vGap) {
    const right = b.x >= a.x + a.width;
    const s = { x: right ? a.x + a.width : a.x, y: ac.y };
    const e = { x: right ? b.x : b.x + b.width, y: bc.y };
    if (s.y === e.y) return [s, e];
    const mx = (s.x + e.x) / 2;
    return [s, { x: mx, y: s.y }, { x: mx, y: e.y }, e];
  }
  const down = b.y >= a.y + a.height;
  const s = { x: ac.x, y: down ? a.y + a.height : a.y };
  const e = { x: bc.x, y: down ? b.y : b.y + b.height };
  if (s.x === e.x) return [s, e];
  const my = (s.y + e.y) / 2;
  return [s, { x: s.x, y: my }, { x: e.x, y: my }, e];
}

export const OUTLINE_GAP = 10;
export const CARD_GAP_X = 40;
export const CARD_GAP_Y = 16;

/**
 * Where a new card goes in the column right of its top-level frame: level with its object, pushed down
 * below any card already there that it would overlap.
 */
export function placeCard(objectY: number, height: number, column: { y: number; height: number }[]): number {
  let y = objectY;
  for (const c of [...column].sort((a, b) => a.y - b.y))
    if (y < c.y + c.height + CARD_GAP_Y && c.y < y + height + CARD_GAP_Y) y = c.y + c.height + CARD_GAP_Y;
  return y;
}

export const pad2 = (n: number) => String(n).padStart(2, "0");
