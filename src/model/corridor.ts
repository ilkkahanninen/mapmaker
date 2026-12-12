import { clamp, corridorEnd, dist, roomOutline } from './geometry';
import type { Corridor, Level, Pt } from './types';

/** Where a corridor's centre line crosses a room's wall. */
export interface Join {
  pt: Pt;
  /** Distance along the centre line from its start (the `from` room's centre). */
  s: number;
  /** Unit vector along the wall that was crossed. */
  wall: Pt;
  /** Unit vector along the corridor, pointing out of the room. */
  out: Pt;
}

export interface CorridorGeometry {
  /** Centre line: `from` room centre, the bends, `to` room centre. */
  pts: Pt[];
  /** Where it leaves the `from` room and enters the `to` room; null if the line never crosses that wall. */
  joins: { from: Join | null; to: Join | null };
  /** The part of the centre line between the two rooms; empty if they overlap. */
  visible: Pt[];
}

const unit = (x: number, y: number): Pt => {
  const l = Math.hypot(x, y) || 1;
  return { x: x / l, y: y / l };
};
const lerp = (a: Pt, b: Pt, t: number): Pt => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

export function polylineLength(pts: Pt[]): number {
  let total = 0;
  for (let i = 1; i < pts.length; i++) total += dist(pts[i - 1], pts[i]);
  return total;
}

/** Where segments p→p2 and q→q2 cross: t along the first, u along the second. */
function crossing(p: Pt, p2: Pt, q: Pt, q2: Pt): { t: number; u: number } | null {
  const rx = p2.x - p.x;
  const ry = p2.y - p.y;
  const sx = q2.x - q.x;
  const sy = q2.y - q.y;
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-9) return null;
  const qx = q.x - p.x;
  const qy = q.y - p.y;
  const t = (qx * sy - qy * sx) / den;
  const u = (qx * ry - qy * rx) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? { t, u } : null;
}

/** The first place a polyline, walked from its start, crosses the outline. */
function firstCrossing(pts: Pt[], outline: Pt[]): Join | null {
  let s = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    let best: { t: number; edge: number } | null = null;
    for (let j = 0; j < outline.length; j++) {
      const hit = crossing(a, b, outline[j], outline[(j + 1) % outline.length]);
      if (hit && hit.t > 1e-6 && (!best || hit.t < best.t)) best = { t: hit.t, edge: j };
    }
    const len = dist(a, b);
    if (best) {
      const q = outline[best.edge];
      const q2 = outline[(best.edge + 1) % outline.length];
      return { pt: lerp(a, b, best.t), s: s + len * best.t, wall: unit(q2.x - q.x, q2.y - q.y), out: unit(b.x - a.x, b.y - a.y) };
    }
    s += len;
  }
  return null;
}

/** The part of a polyline between distances s0 and s1 from its start. */
export function slicePolyline(pts: Pt[], s0: number, s1: number): Pt[] {
  if (s1 <= s0) return [];
  const out: Pt[] = [];
  let s = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const len = dist(a, b);
    const end = s + len;
    if (len > 0 && end >= s0 && s <= s1) {
      if (!out.length) out.push(lerp(a, b, clamp((s0 - s) / len, 0, 1)));
      if (end >= s1) {
        out.push(lerp(a, b, clamp((s1 - s) / len, 0, 1)));
        return out;
      }
      out.push(b);
    }
    s = end;
  }
  return out;
}

/** Point and direction at distance s along a polyline. */
export function pointAlong(pts: Pt[], s: number): { pt: Pt; dir: Pt } | null {
  let walked = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const len = dist(pts[i], pts[i + 1]);
    if (len > 0 && (walked + len >= s || i === pts.length - 2)) {
      const t = clamp((s - walked) / len, 0, 1);
      return { pt: lerp(pts[i], pts[i + 1], t), dir: unit(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y) };
    }
    walked += len;
  }
  return null;
}

export function corridorGeometry(level: Level, c: Corridor): CorridorGeometry | null {
  const a = level.rooms.find((r) => r.id === c.from);
  const b = level.rooms.find((r) => r.id === c.to);
  if (!a || !b) return null;
  const pts = [corridorEnd(a, c.fromAnchor, c.width / 2), ...c.waypoints, corridorEnd(b, c.toAnchor, c.width / 2)];
  const total = polylineLength(pts);
  const from = firstCrossing(pts, roomOutline(a));
  const back = firstCrossing([...pts].reverse(), roomOutline(b));
  const to = back && { ...back, s: total - back.s };
  return { pts, joins: { from, to }, visible: slicePolyline(pts, from?.s ?? 0, to?.s ?? total) };
}

export interface DoorPlacement {
  x: number;
  y: number;
  /** Degrees; the door's long side runs along the wall. */
  angle: number;
  length: number;
  thickness: number;
  /** Drawn as a solid door with a keyhole. */
  locked?: boolean;
}

/**
 * A door straddling the wall where the corridor comes in. A corridor meeting the wall at a slant
 * leaves a wider gap, so the door grows to cover it (up to 2.5× the corridor width).
 */
export function doorPlacement(join: Join, width: number): DoorPlacement {
  const sin = Math.abs(join.out.x * join.wall.y - join.out.y * join.wall.x);
  return {
    x: join.pt.x,
    y: join.pt.y,
    angle: (Math.atan2(join.wall.y, join.wall.x) * 180) / Math.PI,
    length: width / Math.max(sin, 0.4) + 6,
    thickness: clamp(width * 0.36, 6, 11),
  };
}

/** Do two doors overlap, or come within `margin` of each other? Separating-axis test on their rectangles. */
export function doorsTouch(a: DoorPlacement, b: DoorPlacement, margin = 2): boolean {
  const axes = (d: DoorPlacement): [Pt, Pt] => {
    const r = (d.angle * Math.PI) / 180;
    return [
      { x: Math.cos(r), y: Math.sin(r) },
      { x: -Math.sin(r), y: Math.cos(r) },
    ];
  };
  const reach = (d: DoorPlacement, axis: Pt) => {
    const [u, v] = axes(d);
    return (
      (d.length / 2 + margin / 2) * Math.abs(u.x * axis.x + u.y * axis.y) +
      (d.thickness / 2 + margin / 2) * Math.abs(v.x * axis.x + v.y * axis.y)
    );
  };
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return [...axes(a), ...axes(b)].every((axis) => Math.abs(dx * axis.x + dy * axis.y) <= reach(a, axis) + reach(b, axis));
}

/**
 * The doors to draw for a corridor. When both ends have one but the corridor is so short that less
 * than a door's thickness would be left between them, they are joined into one door in the middle.
 */
export function corridorDoors(c: Corridor, g: CorridorGeometry): DoorPlacement[] {
  const ends = [
    [c.from, g.joins.from],
    [c.to, g.joins.to],
  ] as const;
  const doors = ends.flatMap(([room, j]) =>
    c.doors.includes(room) && j ? [{ ...doorPlacement(j, c.width), locked: c.lockedDoors.includes(room) }] : [],
  );
  if (doors.length < 2) return doors;
  const [a, b] = doors;
  if (!doorsTouch(a, b, Math.min(a.thickness, b.thickness))) return doors;
  // A door is the same both ways round, so the first door's angle will do for the joined one.
  // It is locked if either of the two was.
  return [
    { ...a, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, length: Math.max(a.length, b.length), locked: a.locked || b.locked },
  ];
}

/**
 * Step lines across the visible part of a corridor. Steps are full width at the top and narrow
 * towards the bottom, as if looking down the stairwell.
 */
export function stairSteps(visible: Pt[], width: number, topAtEnd: boolean): [Pt, Pt][] {
  const total = polylineLength(visible);
  if (total < 1) return [];
  const gap = clamp(width * 0.2, 3.5, 7);
  const half = width * 0.46;
  const steps: [Pt, Pt][] = [];
  // Room to leave at bend i so steps of neighbouring segments don't cross on the inside corner:
  // the sharper the turn, the more.
  const bendPad = (i: number) => {
    const p = visible[i - 1];
    const q = visible[i];
    const r = visible[i + 1];
    const d1 = unit(q.x - p.x, q.y - p.y);
    const d2 = unit(r.x - q.x, r.y - q.y);
    const turn = Math.acos(clamp(d1.x * d2.x + d1.y * d2.y, -1, 1));
    return Math.min(half * Math.tan(turn / 2), width) + gap / 2;
  };
  let walked = 0;
  for (let i = 0; i < visible.length - 1; i++) {
    const a = visible[i];
    const b = visible[i + 1];
    const len = dist(a, b);
    if (len < 1e-6) continue;
    const d = unit(b.x - a.x, b.y - a.y);
    const startPad = i === 0 ? gap / 2 : bendPad(i);
    const endPad = i === visible.length - 2 ? gap / 2 : bendPad(i + 1);
    for (let s = startPad; s <= len - endPad + 1e-6; s += gap) {
      const along = (walked + s) / total;
      const height = topAtEnd ? along : 1 - along;
      const h = half * (0.5 + 0.5 * height);
      const c = { x: a.x + d.x * s, y: a.y + d.y * s };
      steps.push([
        { x: c.x - d.y * h, y: c.y + d.x * h },
        { x: c.x + d.y * h, y: c.y - d.x * h },
      ]);
    }
    walked += len;
  }
  return steps;
}

/** Arrow in the middle of the visible corridor, pointing the way it can be walked. */
export function oneWayArrow(visible: Pt[], forward: boolean): { x: number; y: number; angle: number } | null {
  const mid = pointAlong(visible, polylineLength(visible) / 2);
  if (!mid) return null;
  const dir = forward ? mid.dir : { x: -mid.dir.x, y: -mid.dir.y };
  return { x: mid.pt.x, y: mid.pt.y, angle: (Math.atan2(dir.y, dir.x) * 180) / Math.PI };
}

/**
 * How a corridor is described in the key, seen from one room towards the other. `doorCount` is how
 * many doors are drawn, which is one when a short corridor's two doors are joined.
 */
export function corridorFeatures(c: Corridor, toward: string, doorCount = c.doors.length): string[] {
  const features: string[] = [];
  const locked = (room: string) => c.lockedDoors.includes(room);
  if (doorCount === 1) {
    // A single door, or the two joined into one: locked if any of them is.
    features.push(c.doors.some(locked) ? 'locked door' : 'door');
  } else if (doorCount > 1) {
    const near = locked(toward === c.to ? c.from : c.to);
    const far = locked(toward);
    features.push(
      near && far ? 'locked doors' : near ? 'doors with the near one locked' : far ? 'doors with the far one locked' : 'doors',
    );
  }
  if (c.stairsTop) features.push(c.stairsTop === toward ? 'stairs up' : 'stairs down');
  if (c.oneWayTo) features.push(c.oneWayTo === toward ? 'one-way out' : 'one-way in');
  return features;
}
