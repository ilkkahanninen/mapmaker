import polylabel from 'polylabel';
import type { Anchor, Level, Pt, RectRoom, Room } from './types';

export interface BBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

export const GRID = 10;
export const snapValue = (v: number, grid = GRID) => Math.round(v / grid) * grid;

export function roomOutline(r: Room): Pt[] {
  if (r.shape === 'rect') {
    return [
      { x: r.x, y: r.y },
      { x: r.x + r.w, y: r.y },
      { x: r.x + r.w, y: r.y + r.h },
      { x: r.x, y: r.y + r.h },
    ];
  }
  return r.points;
}

function average(pts: Pt[]): Pt {
  if (!pts.length) return { x: 0, y: 0 };
  let x = 0;
  let y = 0;
  for (const p of pts) {
    x += p.x;
    y += p.y;
  }
  return { x: x / pts.length, y: y / pts.length };
}

const labelCache = new WeakMap<Room, Pt>();

/** A point well inside the room: used for the number label and corridor endpoints. */
export function labelPoint(r: Room): Pt {
  if (r.shape === 'rect') return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
  const cached = labelCache.get(r);
  if (cached) return cached;
  let p: Pt;
  if (r.points.length < 3) {
    p = average(r.points);
  } else {
    const [x, y] = polylabel([r.points.map((q) => [q.x, q.y] as [number, number])], 0.5);
    p = Number.isFinite(x) && Number.isFinite(y) ? { x, y } : average(r.points);
  }
  labelCache.set(r, p);
  return p;
}

export function bboxOf(pts: Pt[]): BBox {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY };
}

export function pointInPolygon(p: Pt, poly: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

export function distToSegment(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return dist(p, a);
  const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / len2, 0, 1);
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

export function distToPolyline(p: Pt, pts: Pt[]): number {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) best = Math.min(best, distToSegment(p, pts[i], pts[i + 1]));
  return best;
}

const ARROWS = ['→', '↘', '↓', '↙', '←', '↖', '↑', '↗'];

/** 8-way arrow pointing from a to b (screen coordinates: y grows downwards). */
export function direction8(a: Pt, b: Pt): string {
  const ang = Math.atan2(b.y - a.y, b.x - a.x);
  const i = (((Math.round(ang / (Math.PI / 4)) % 8) + 8) % 8);
  return ARROWS[i];
}

export function polylinePath(pts: Pt[]): string {
  return pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' ');
}

export function polygonPath(pts: Pt[]): string {
  return pts.length ? `${polylinePath(pts)} Z` : '';
}

/** The least distance a corridor end is kept from the walls, so the corridor still crosses them. */
const END_INSET = 1;

interface WallPoint {
  pt: Pt;
  /** Unit normal of the wall (either side). */
  n: Pt;
  dist: number;
}

/** The nearest point on each wall of a polygon, nearest first. */
function wallsByDistance(outline: Pt[], p: Pt): WallPoint[] {
  const out: WallPoint[] = [];
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i];
    const b = outline[(i + 1) % outline.length];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len === 0) continue;
    const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / (len * len), 0, 1);
    const pt = { x: a.x + t * dx, y: a.y + t * dy };
    out.push({ pt, n: { x: -dy / len, y: dx / len }, dist: dist(p, pt) });
  }
  return out.sort((x, y) => x.dist - y.dist);
}

/**
 * Move p inside the polygon to at least d from its walls, by stepping in from the nearest wall
 * (a few times over, for corners). Null if that doesn't settle.
 */
function pushInside(outline: Pt[], p: Pt, d: number): Pt | null {
  let q = p;
  for (let i = 0; i < 4; i++) {
    const walls = wallsByDistance(outline, q);
    if (!walls.length) return null;
    if (walls[0].dist >= d - 1e-6 && pointInPolygon(q, outline)) return q;
    const next = walls
      .slice(0, 3)
      .flatMap((w) => [d, -d].map((k) => ({ x: w.pt.x + w.n.x * k, y: w.pt.y + w.n.y * k })))
      .find((c) => pointInPolygon(c, outline));
    if (!next) return null;
    q = next;
  }
  return null;
}

/**
 * A corridor end placed at p, kept inside the room and `inset` from its walls (half the corridor's
 * width, so the corridor doesn't show outside the room). In a room too narrow for that it is
 * kept 1 unit in, and failing everything it goes to the room's centre.
 */
export function keepInside(r: Room, p: Pt, inset = END_INSET): Pt {
  if (r.shape === 'rect') {
    const ix = Math.min(Math.max(inset, END_INSET), r.w / 2);
    const iy = Math.min(Math.max(inset, END_INSET), r.h / 2);
    return { x: clamp(p.x, r.x + ix, r.x + r.w - ix), y: clamp(p.y, r.y + iy, r.y + r.h - iy) };
  }
  const outline = roomOutline(r);
  for (const d of inset > END_INSET ? [inset, END_INSET] : [END_INSET]) {
    const q = pushInside(outline, p, d);
    if (q) return q;
  }
  // Last resort: as far from the centre towards p as stays inside.
  const centre = labelPoint(r);
  let best = centre;
  for (let k = 1; k <= 64; k++) {
    const c = { x: centre.x + ((p.x - centre.x) * k) / 64, y: centre.y + ((p.y - centre.y) * k) / 64 };
    if (!pointInPolygon(c, outline) || wallsByDistance(outline, c)[0].dist < END_INSET) break;
    best = c;
  }
  return best;
}

/**
 * The point a corridor end sits at in a room: its anchor, or the room's centre (label point)
 * when it has none. An anchored end is always inside the room and `inset` from its walls, also
 * after the room is reshaped or the corridor widened.
 */
export function corridorEnd(r: Room, anchor: Anchor | null, inset = END_INSET): Pt {
  if (!anchor) return labelPoint(r);
  const b = bboxOf(roomOutline(r));
  const p = { x: b.minX + anchor.u * (b.maxX - b.minX), y: b.minY + anchor.v * (b.maxY - b.minY) };
  return keepInside(r, p, inset);
}

/** The anchor that puts a corridor end at p, or as near p as it can be inside the room. */
export function anchorAt(r: Room, p: Pt, inset = END_INSET): Anchor | null {
  const b = bboxOf(roomOutline(r));
  const w = b.maxX - b.minX;
  const h = b.maxY - b.minY;
  if (!(w > 0 && h > 0)) return null;
  const q = keepInside(r, p, inset);
  return { u: clamp((q.x - b.minX) / w, 0, 1), v: clamp((q.y - b.minY) / h, 0, 1) };
}

export function roomAt(level: Level, p: Pt): Room | undefined {
  for (let i = level.rooms.length - 1; i >= 0; i--) {
    const r = level.rooms[i];
    if (pointInPolygon(p, roomOutline(r))) return r;
  }
  return undefined;
}

export function movedRoom(r: Room, dx: number, dy: number): Room {
  if (r.shape === 'rect') return { ...r, x: r.x + dx, y: r.y + dy };
  return { ...r, points: r.points.map((p) => ({ x: p.x + dx, y: p.y + dy })) };
}

export function resizeRect(o: RectRoom, dir: string, p: Pt, min = 8): RectRoom {
  let x1 = o.x;
  let y1 = o.y;
  let x2 = o.x + o.w;
  let y2 = o.y + o.h;
  if (dir.includes('w')) x1 = p.x;
  if (dir.includes('e')) x2 = p.x;
  if (dir.includes('n')) y1 = p.y;
  if (dir.includes('s')) y2 = p.y;
  return {
    ...o,
    x: Math.min(x1, x2),
    y: Math.min(y1, y2),
    w: Math.max(min, Math.abs(x2 - x1)),
    h: Math.max(min, Math.abs(y2 - y1)),
  };
}

/** Half-size of a stamp's box at scale 1. */
export const STAMP_RADIUS = 16;

export function levelBounds(level: Level): BBox | null {
  const pts: Pt[] = [];
  for (const r of level.rooms) pts.push(...roomOutline(r));
  for (const c of level.corridors) pts.push(...c.waypoints);
  for (const s of level.stamps) {
    const r = STAMP_RADIUS * s.scale;
    pts.push({ x: s.x - r, y: s.y - r }, { x: s.x + r, y: s.y + r });
  }
  for (const s of level.scribbles) {
    for (const [x, y] of s.points) pts.push({ x: x - s.size, y: y - s.size }, { x: x + s.size, y: y + s.size });
  }
  // Each level has its own background image.
  const bg = level.background;
  if (bg) {
    pts.push({ x: bg.x, y: bg.y }, { x: bg.x + bg.width * bg.scale, y: bg.y + bg.height * bg.scale });
  }
  return pts.length ? bboxOf(pts) : null;
}
