import polylabel from 'polylabel';
import type { Level, Pt, RectRoom, Room } from './types';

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
