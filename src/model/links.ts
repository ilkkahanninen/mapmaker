import { corridorDoors, corridorFeatures, corridorGeometry } from './corridor';
import { corridorEnd, direction8 } from './geometry';
import type { Corridor, Level, MapDoc, Pt, Room } from './types';

export interface RoomInfo {
  room: Room;
  level: Level;
  levelIndex: number;
  /** Numbers run on continuously from one level to the next. */
  number: number;
}

const indexCache = new WeakMap<MapDoc, Map<string, RoomInfo>>();

/** Every room in the document, keyed by id. Cached per (immutable) document. */
export function roomIndex(doc: MapDoc): Map<string, RoomInfo> {
  let index = indexCache.get(doc);
  if (index) return index;
  index = new Map();
  let n = doc.settings.startNumber;
  doc.levels.forEach((level, levelIndex) => {
    for (const room of level.rooms) index!.set(room.id, { room, level, levelIndex, number: n++ });
  });
  indexCache.set(doc, index);
  return index;
}

export function roomNumber(doc: MapDoc, roomId: string): number {
  return roomIndex(doc).get(roomId)?.number ?? -1;
}

/** Number of the level's first room (also what the next room would get if it is empty). */
export function firstNumber(doc: MapDoc, levelId: string): number {
  let n = doc.settings.startNumber;
  for (const level of doc.levels) {
    if (level.id === levelId) return n;
    n += level.rooms.length;
  }
  return n;
}

export function levelLabel(doc: MapDoc, level: Level): string {
  const n = doc.levels.findIndex((l) => l.id === level.id) + 1;
  return level.name.trim() || `Level ${n}`;
}

export function roomTitle(doc: MapDoc, room: Room): string {
  const n = roomNumber(doc, room.id);
  return room.name.trim() ? `${n}: ${room.name.trim()}` : `${n}`;
}

/** The corridor's end in room A (its centre unless moved), the bend points, then its end in room B. */
export function corridorPoints(level: Level, c: Corridor): Pt[] | null {
  const a = level.rooms.find((r) => r.id === c.from);
  const b = level.rooms.find((r) => r.id === c.to);
  if (!a || !b) return null;
  return [corridorEnd(a, c.fromAnchor, c.width / 2), ...c.waypoints, corridorEnd(b, c.toAnchor, c.width / 2)];
}

export interface RoomLink {
  kind: 'corridor' | 'level';
  /** Corridor or level link id. */
  id: string;
  room: Room;
  level: Level;
  number: number;
  arrow: string;
  label: string;
  /** Corridor features seen from this room, e.g. "door", "stairs up", "one-way out". */
  features: string[];
}

/** Doors as drawn: a short corridor's two doors are joined into one. */
function drawnDoors(level: Level, c: Corridor): number {
  if (c.doors.length < 2) return c.doors.length;
  const g = corridorGeometry(level, c);
  return g ? Math.max(1, corridorDoors(c, g).length) : c.doors.length;
}

export const LEVEL_DOWN = '⇊';
export const LEVEL_UP = '⇈';

/**
 * Rooms connected to the given room, sorted by number: corridors on the same level (with the
 * direction the corridor leaves in) and hand-made links to other levels (⇊ down, ⇈ up).
 */
export function roomLinks(doc: MapDoc, roomId: string): RoomLink[] {
  const index = roomIndex(doc);
  const self = index.get(roomId);
  if (!self) return [];
  const links: RoomLink[] = [];

  for (const c of self.level.corridors) {
    if (c.from !== roomId && c.to !== roomId) continue;
    const otherId = c.from === roomId ? c.to : c.from;
    const other = index.get(otherId);
    const pts = corridorPoints(self.level, c);
    if (!other || other.level !== self.level || !pts) continue;
    // The direction the corridor leaves this room: from its end here to the next point along it.
    const [start, next] = c.from === roomId ? [pts[0], pts[1]] : [pts[pts.length - 1], pts[pts.length - 2]];
    links.push({
      kind: 'corridor',
      id: c.id,
      room: other.room,
      level: other.level,
      number: other.number,
      arrow: direction8(start, next),
      label: c.label,
      features: corridorFeatures(c, otherId, drawnDoors(self.level, c)),
    });
  }

  for (const l of doc.levelLinks) {
    const otherId = l.from === roomId ? l.to : l.to === roomId ? l.from : null;
    const other = otherId && index.get(otherId);
    if (!other) continue;
    links.push({
      kind: 'level',
      id: l.id,
      room: other.room,
      level: other.level,
      number: other.number,
      arrow: other.levelIndex > self.levelIndex ? LEVEL_DOWN : LEVEL_UP,
      label: l.label,
      features: [],
    });
  }

  return links.sort((a, b) => a.number - b.number);
}

/**
 * How an arrow is shown: ⇊/⇈ are tiny or missing in many fonts, so level arrows are drawn as two
 * regular arrows (styled tight in CSS) that match the corridor arrows.
 */
export function displayArrow(arrow: string): string {
  return arrow === LEVEL_DOWN ? '↓↓' : arrow === LEVEL_UP ? '↑↑' : arrow;
}

/** Arrows for a room's links to other levels, e.g. "⇊" or "⇈⇊" (for the editor badge). */
export function levelLinkArrows(doc: MapDoc, roomId: string): string {
  const arrows = new Set(roomLinks(doc, roomId).filter((l) => l.kind === 'level').map((l) => l.arrow));
  return [LEVEL_UP, LEVEL_DOWN].filter((a) => arrows.has(a)).join('');
}
