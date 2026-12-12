import { doorsTouch } from './corridor';
import { distToSegment, pointInPolygon, roomOutline, STAMP_RADIUS } from './geometry';
import type { Level, Pt, Scribble, Stamp } from './types';

/** The objects and ink that sit in a room, as they were when a move started. */
export interface RoomContents {
  stamps: Stamp[];
  scribbles: Scribble[];
}

/**
 * Objects and ink that belong to a room and move with it. A point belongs to the topmost room
 * it is inside (so things in a room nested inside another stay with the inner room); a point
 * outside every room belongs to the nearest room whose wall is within reach, so a door placed
 * on the wall comes along too. An object belongs to the room its centre belongs to; ink
 * belongs to a room only if all of it does.
 */
export function roomContents(level: Level, roomId: string): RoomContents {
  const rooms = level.rooms.map((r) => ({ id: r.id, outline: roomOutline(r) }));
  const owner = (p: Pt, reach: number): string | undefined => {
    for (let i = rooms.length - 1; i >= 0; i--) if (pointInPolygon(p, rooms[i].outline)) return rooms[i].id;
    let best: string | undefined;
    let bestDist = reach;
    for (const r of rooms) {
      const d = distToOutline(p, r.outline);
      if (d <= bestDist) {
        bestDist = d;
        best = r.id;
      }
    }
    return best;
  };
  return {
    stamps: level.stamps.filter((s) => owner(s, STAMP_RADIUS * s.scale * 0.6) === roomId),
    scribbles: level.scribbles.filter(
      (s) => s.points.length > 0 && s.points.every(([x, y]) => owner({ x, y }, Math.max(s.size, 4)) === roomId),
    ),
  };
}

function distToOutline(p: Pt, outline: Pt[]): number {
  let best = Infinity;
  for (let i = 0; i < outline.length; i++) {
    best = Math.min(best, distToSegment(p, outline[i], outline[(i + 1) % outline.length]));
  }
  return best;
}

/** Put a room's contents at their starting place shifted by (dx, dy). Works on immer drafts. */
export function placeContents(level: Level, start: RoomContents, dx: number, dy: number) {
  for (const o of start.stamps) {
    const s = level.stamps.find((x) => x.id === o.id);
    if (s) {
      s.x = o.x + dx;
      s.y = o.y + dy;
    }
  }
  for (const o of start.scribbles) {
    const s = level.scribbles.find((x) => x.id === o.id);
    if (s) s.points = o.points.map(([x, y, p]) => [x + dx, y + dy, p]);
  }
}

// ---------- Stacking order of objects ----------

export type StackMove = 'front' | 'forward' | 'backward' | 'back';

function overlaps(a: Stamp, b: Stamp): boolean {
  const box = (s: Stamp) => ({ x: s.x, y: s.y, angle: s.rotation, length: 2 * STAMP_RADIUS * s.scale, thickness: 2 * STAMP_RADIUS * s.scale });
  return doorsTouch(box(a), box(b), 0);
}

/** How many objects overlapping this one are drawn below and above it. */
export function stackNeighbours(stamps: Stamp[], id: string): { below: number; above: number } {
  const i = stamps.findIndex((s) => s.id === id);
  if (i < 0) return { below: 0, above: 0 };
  let below = 0;
  let above = 0;
  stamps.forEach((s, j) => {
    if (j !== i && overlaps(stamps[i], s)) {
      if (j < i) below++;
      else above++;
    }
  });
  return { below, above };
}

/**
 * The objects in their new drawing order (later is on top), or null if the move would change
 * nothing visible. Forward and backward step past the next overlapping object, since swapping
 * with one elsewhere on the map would look like nothing happened.
 */
export function restacked(stamps: Stamp[], id: string, move: StackMove): Stamp[] | null {
  const i = stamps.findIndex((s) => s.id === id);
  if (i < 0) return null;
  const me = stamps[i];
  const hits = stamps.flatMap((s, j) => (j !== i && overlaps(me, s) ? [j] : []));
  const above = hits.filter((j) => j > i);
  const below = hits.filter((j) => j < i);
  const rest = stamps.filter((s) => s !== me);
  const insertAt = (j: number) => [...rest.slice(0, j), me, ...rest.slice(j)];
  switch (move) {
    case 'front':
      return above.length ? [...rest, me] : null;
    case 'back':
      return below.length ? [me, ...rest] : null;
    case 'forward':
      // Just above the nearest overlapping object above (its index in `rest` is one less).
      return above.length ? insertAt(above[0]) : null;
    case 'backward':
      // Just below the nearest overlapping object below (its index is unchanged in `rest`).
      return below.length ? insertAt(below[below.length - 1]) : null;
  }
}
