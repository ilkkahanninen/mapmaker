import type { Draft } from 'immer';
import { labelPoint, movedRoom } from '../model/geometry';
import { roomIndex } from '../model/links';
import { placeContents, restacked, roomContents, type RoomContents, type StackMove } from '../model/objects';
import {
  createAdversary,
  createEventTable,
  createLevel,
  resizeEntries,
  newId,
  type Adversary,
  type Anchor,
  type Background,
  type Corridor,
  type EventTable,
  type Level,
  type MapDoc,
  type Pt,
  type Room,
  type Stamp,
  type StampKind,
  type StrokePoint,
} from '../model/types';
import { currentLevel, useStore, type Selection } from './store';

const st = () => useStore.getState();

export function addRectRoom(x: number, y: number, w: number, h: number): string {
  const id = newId();
  st().changeLevel((l) => {
    l.rooms.push({ id, shape: 'rect', x, y, w, h, name: '', description: '', adversaries: [] });
  });
  st().select({ kind: 'room', id });
  useStore.setState({ focusName: id, roomTab: 'details' });
  return id;
}

export function addPolyRoom(points: Pt[]): string {
  const id = newId();
  st().changeLevel((l) => {
    l.rooms.push({
      id,
      shape: 'polygon',
      points: points.map((p) => ({ ...p })),
      name: '',
      description: '',
      adversaries: [],
    });
  });
  st().select({ kind: 'room', id });
  useStore.setState({ focusName: id, roomTab: 'details' });
  return id;
}

/** Remove a room with its corridors and links to other levels. */
export function deleteRoomDraft(d: Draft<MapDoc>, id: string) {
  for (const l of d.levels) {
    l.rooms = l.rooms.filter((r) => r.id !== id);
    l.corridors = l.corridors.filter((c) => c.from !== id && c.to !== id);
  }
  d.levelLinks = d.levelLinks.filter((x) => x.from !== id && x.to !== id);
}

export function deleteSelection() {
  const sel = st().selection;
  if (!sel) return;
  const { kind, id } = sel;
  st().changeLevel((l, d) => {
    if (kind === 'room') deleteRoomDraft(d, id);
    else if (kind === 'corridor') l.corridors = l.corridors.filter((c) => c.id !== id);
    else if (kind === 'stamp') l.stamps = l.stamps.filter((s) => s.id !== id);
    else l.scribbles = l.scribbles.filter((s) => s.id !== id);
  });
  st().select(null);
}

/** Reorder a room within its level so it gets number n (clamped to the level's range). */
export function setRoomNumber(id: string, n: number) {
  const info = roomIndex(st().doc).get(id);
  if (!info) return;
  const first = info.number - info.level.rooms.findIndex((r) => r.id === id);
  st().change(
    (d) => {
      const level = d.levels.find((l) => l.id === info.level.id);
      if (!level) return;
      const from = level.rooms.findIndex((r) => r.id === id);
      const to = Math.max(0, Math.min(level.rooms.length - 1, Math.round(n) - first));
      if (from < 0 || to === from) return;
      const [room] = level.rooms.splice(from, 1);
      level.rooms.splice(to, 0, room);
    },
    // Typing a number digit by digit is one undo step.
    { key: `rnum:${id}` },
  );
}

export function moveRoomOrder(id: string, delta: number) {
  const info = roomIndex(st().doc).get(id);
  if (info) setRoomNumber(id, info.number + delta);
}

export function convertToPolygon(id: string) {
  st().changeLevel((l) => {
    const i = l.rooms.findIndex((r) => r.id === id);
    const r = l.rooms[i];
    if (!r || r.shape !== 'rect') return;
    l.rooms[i] = {
      id: r.id,
      name: r.name,
      description: r.description,
      adversaries: r.adversaries,
      shape: 'polygon',
      points: [
        { x: r.x, y: r.y },
        { x: r.x + r.w, y: r.y },
        { x: r.x + r.w, y: r.y + r.h },
        { x: r.x, y: r.y + r.h },
      ],
    };
  });
}

export function corridorExists(level: Level, a: string, b: string): boolean {
  return level.corridors.some((c) => (c.from === a && c.to === b) || (c.from === b && c.to === a));
}

export function addCorridor(from: string, to: string): string | null {
  const s = st();
  if (from === to || corridorExists(currentLevel(s), from, to)) return null;
  const id = newId();
  const corridor: Corridor = {
    id,
    from,
    to,
    width: s.doc.settings.corridorWidth,
    fromAnchor: null,
    toAnchor: null,
    waypoints: [],
    label: '',
    doors: [],
    lockedDoors: [],
    stairsTop: null,
    oneWayTo: null,
  };
  s.changeLevel((l) => {
    l.corridors.push(corridor);
  });
  s.select({ kind: 'corridor', id });
  useStore.setState({ lastCorridorId: id });
  return id;
}

/**
 * The corridor added most recently: the one added last in this session, or after a reload
 * (or if that one is gone) the last corridor on the current level.
 */
function newestCorridorId(): string | undefined {
  const s = st();
  const id = s.lastCorridorId;
  if (id && s.doc.levels.some((l) => l.corridors.some((c) => c.id === id))) return id;
  return currentLevel(s).corridors.at(-1)?.id;
}

/** Put one end of a corridor at a place in its room (an anchor), or back at the room's centre (null). */
export function setCorridorEnd(id: string, end: 'from' | 'to', anchor: Anchor | null) {
  editCorridor(id, (c) => {
    c[end === 'from' ? 'fromAnchor' : 'toAnchor'] = anchor;
  });
}

/** Put both ends of a corridor back at their rooms' centres. */
export function centreCorridorEnds(id: string) {
  editCorridor(id, (c) => {
    c.fromAnchor = null;
    c.toAnchor = null;
  });
}

/** Take out all of a corridor's bends. */
export function straightenCorridor(id: string) {
  editCorridor(id, (c) => {
    c.waypoints = [];
  });
}

/** Take out one bend of a corridor. */
export function removeCorridorBend(id: string, index: number) {
  editCorridor(id, (c) => {
    c.waypoints.splice(index, 1);
  });
}

/** Take out one corner of a polygon room (it keeps at least three). */
export function deletePolygonPoint(id: string, index: number) {
  st().changeLevel((l) => {
    const r = l.rooms.find((x) => x.id === id);
    if (r?.shape === 'polygon' && r.points.length > 3) r.points.splice(index, 1);
  });
}

/**
 * Set a corridor's width. Changing the newest corridor's width also sets the width for new
 * corridors (in the same undo step), so the next corridor matches the previous one.
 */
export function setCorridorWidth(id: string, width: number) {
  const newest = newestCorridorId() === id;
  st().changeLevel(
    (l, d) => {
      const c = l.corridors.find((x) => x.id === id);
      if (!c) return;
      c.width = width;
      if (newest) d.settings.corridorWidth = width;
    },
    { key: `cwidth:${id}` },
  );
}

// ---------- Corridor features (on the current level) ----------

function editCorridor(id: string, fn: (c: Draft<Corridor>) => void) {
  st().changeLevel((l) => {
    const c = l.corridors.find((x) => x.id === id);
    if (c) fn(c);
  });
}

/** Put a door where the corridor meets one of its rooms, or take it away. */
export function setCorridorDoor(id: string, roomId: string, on: boolean) {
  editCorridor(id, (c) => {
    if (roomId !== c.from && roomId !== c.to) return;
    const ends = new Set(c.doors);
    if (on) ends.add(roomId);
    else ends.delete(roomId);
    c.doors = [c.from, c.to].filter((r) => ends.has(r));
    c.lockedDoors = c.lockedDoors.filter((r) => ends.has(r));
  });
}

/** Lock or unlock the door where the corridor meets a room (only if there is a door there). */
export function setCorridorDoorLocked(id: string, roomId: string, locked: boolean) {
  editCorridor(id, (c) => {
    if (!c.doors.includes(roomId)) return;
    const set = new Set(c.lockedDoors);
    if (locked) set.add(roomId);
    else set.delete(roomId);
    c.lockedDoors = [c.from, c.to].filter((r) => set.has(r));
  });
}

export type DoorState = 'none' | 'door' | 'locked';

/** No door, a door or a locked door where the corridor meets a room, as one undo step. */
export function setCorridorDoorState(id: string, roomId: string, state: DoorState) {
  editCorridor(id, (c) => {
    if (roomId !== c.from && roomId !== c.to) return;
    const doors = new Set(c.doors);
    const locked = new Set(c.lockedDoors);
    if (state === 'none') doors.delete(roomId);
    else doors.add(roomId);
    if (state === 'locked') locked.add(roomId);
    else locked.delete(roomId);
    c.doors = [c.from, c.to].filter((r) => doors.has(r));
    c.lockedDoors = [c.from, c.to].filter((r) => locked.has(r) && doors.has(r));
  });
}

/** Stairs with the given room at the top, or none (null). */
export function setCorridorStairs(id: string, top: string | null) {
  editCorridor(id, (c) => {
    if (top === null || top === c.from || top === c.to) c.stairsTop = top;
  });
}

/** Make the corridor lead only to the given room, or both ways again (null). */
export function setCorridorOneWay(id: string, to: string | null) {
  editCorridor(id, (c) => {
    if (to === null || to === c.from || to === c.to) c.oneWayTo = to;
  });
}

export function addStamp(kind: StampKind, p: Pt): string {
  const id = newId();
  st().changeLevel((l) => {
    l.stamps.push({ id, kind, x: p.x, y: p.y, rotation: 0, scale: 1 });
  });
  st().select({ kind: 'stamp', id });
  return id;
}

export function addScribble(points: StrokePoint[], size: number, color: string): string {
  const id = newId();
  st().changeLevel((l) => {
    l.scribbles.push({ id, points, size, color });
  });
  return id;
}

/** Move the selection by (dx, dy). A room takes `contents` (its objects and ink) along. */
function translateDraft(l: Draft<Level>, sel: NonNullable<Selection>, dx: number, dy: number, contents?: RoomContents) {
  if (sel.kind === 'room') {
    const i = l.rooms.findIndex((r) => r.id === sel.id);
    if (i < 0) return;
    l.rooms[i] = movedRoom(l.rooms[i] as Room, dx, dy);
    if (contents) placeContents(l as Level, contents, dx, dy);
  } else if (sel.kind === 'stamp') {
    const s = l.stamps.find((x) => x.id === sel.id);
    if (s) {
      s.x += dx;
      s.y += dy;
    }
  } else if (sel.kind === 'scribble') {
    const s = l.scribbles.find((x) => x.id === sel.id);
    if (s) s.points = s.points.map(([x, y, p]) => [x + dx, y + dy, p]);
  } else {
    const c = l.corridors.find((x) => x.id === sel.id);
    if (c) c.waypoints = c.waypoints.map((p) => ({ x: p.x + dx, y: p.y + dy }));
  }
}

/** Change an object's place in the drawing order on the current level. */
export function restackStamp(id: string, move: StackMove) {
  st().changeLevel((l) => {
    const order = restacked(l.stamps as Stamp[], id, move);
    if (order) l.stamps = order;
  });
}

export function nudgeSelection(dx: number, dy: number) {
  const sel = st().selection;
  if (!sel) return;
  const contents = sel.kind === 'room' ? roomContents(currentLevel(st()), sel.id) : undefined;
  st().changeLevel((l) => translateDraft(l, sel, dx, dy, contents), { key: `nudge:${sel.id}` });
}

export function duplicateSelection() {
  const s = st();
  const sel = s.selection;
  if (!sel) return;
  const level = currentLevel(s);
  const id = newId();
  const OFFSET = 20;
  if (sel.kind === 'room') {
    const r = level.rooms.find((x) => x.id === sel.id);
    if (!r) return;
    s.changeLevel((l) => {
      l.rooms.push({ ...movedRoom(r, OFFSET, OFFSET), id, adversaries: r.adversaries.map((a) => ({ ...a, id: newId() })) });
    });
  } else if (sel.kind === 'stamp') {
    const t = level.stamps.find((x) => x.id === sel.id);
    if (!t) return;
    s.changeLevel((l) => {
      l.stamps.push({ ...t, id, x: t.x + OFFSET, y: t.y + OFFSET });
    });
  } else if (sel.kind === 'scribble') {
    const t = level.scribbles.find((x) => x.id === sel.id);
    if (!t) return;
    s.changeLevel((l) => {
      l.scribbles.push({ ...t, id, points: t.points.map(([x, y, p]) => [x + OFFSET, y + OFFSET, p]) });
    });
  } else return;
  s.select({ kind: sel.kind, id });
}

export function updateRoom(id: string, patch: Partial<Pick<Room, 'name' | 'description'>>, key?: string) {
  st().change(
    (d) => {
      for (const l of d.levels) {
        const r = l.rooms.find((x) => x.id === id);
        if (r) Object.assign(r, patch);
      }
    },
    { key },
  );
}

// ---------- Adversaries (belong to a room, printed in the key) ----------

function findRoomDraft(d: Draft<MapDoc>, roomId: string) {
  for (const l of d.levels) {
    const r = l.rooms.find((x) => x.id === roomId);
    if (r) return r;
  }
  return undefined;
}

export function addAdversary(roomId: string): string {
  const adversary = createAdversary();
  st().change((d) => {
    findRoomDraft(d, roomId)?.adversaries.push(adversary);
  });
  return adversary.id;
}

export function updateAdversary(
  roomId: string,
  adversaryId: string,
  patch: Partial<Omit<Adversary, 'id'>>,
  key?: string,
) {
  st().change(
    (d) => {
      const a = findRoomDraft(d, roomId)?.adversaries.find((x) => x.id === adversaryId);
      if (a) Object.assign(a, patch);
    },
    { key },
  );
}

export function removeAdversary(roomId: string, adversaryId: string) {
  st().change((d) => {
    const r = findRoomDraft(d, roomId);
    if (r) r.adversaries = r.adversaries.filter((x) => x.id !== adversaryId);
  });
}

/** Move an adversary to another room, after the adversaries already there. */
export function transferAdversary(fromRoomId: string, adversaryId: string, toRoomId: string) {
  if (fromRoomId === toRoomId) return;
  st().change((d) => {
    const from = findRoomDraft(d, fromRoomId);
    const to = findRoomDraft(d, toRoomId);
    const i = from?.adversaries.findIndex((x) => x.id === adversaryId) ?? -1;
    if (!from || !to || i < 0) return;
    const [a] = from.adversaries.splice(i, 1);
    to.adversaries.push(a);
  });
}

/** Copy an adversary within its room, right after it. Returns the copy's id. */
export function duplicateAdversary(roomId: string, adversaryId: string): string | null {
  const id = newId();
  let done = false;
  st().change((d) => {
    const r = findRoomDraft(d, roomId);
    const i = r?.adversaries.findIndex((x) => x.id === adversaryId) ?? -1;
    if (!r || i < 0) return;
    r.adversaries.splice(i + 1, 0, { ...r.adversaries[i], id });
    done = true;
  });
  return done ? id : null;
}

export function moveAdversary(roomId: string, adversaryId: string, delta: number) {
  st().change((d) => {
    const r = findRoomDraft(d, roomId);
    if (!r) return;
    const from = r.adversaries.findIndex((x) => x.id === adversaryId);
    const to = from + delta;
    if (from < 0 || to < 0 || to >= r.adversaries.length) return;
    const [a] = r.adversaries.splice(from, 1);
    r.adversaries.splice(to, 0, a);
  });
}

// ---------- Random event tables (on the current level) ----------

function findTable(l: Draft<Level>, id: string) {
  return l.eventTables.find((t) => t.id === id);
}

export function addEventTable(): string {
  const table = createEventTable();
  st().changeLevel((l) => {
    l.eventTables.push(table);
  });
  return table.id;
}

export function updateEventTable(id: string, patch: Partial<Pick<EventTable, 'title' | 'trigger'>>, key?: string) {
  st().changeLevel(
    (l) => {
      const t = findTable(l, id);
      if (t) Object.assign(t, patch);
    },
    { key },
  );
}

export function updateEventEntry(id: string, index: number, text: string, key?: string) {
  st().changeLevel(
    (l) => {
      const t = findTable(l, id);
      if (t && index >= 0 && index < t.entries.length) t.entries[index] = text;
    },
    { key },
  );
}

/** Change the die; rows are added empty or dropped from the end. */
export function setEventTableDie(id: string, die: number) {
  st().changeLevel((l) => {
    const t = findTable(l, id);
    if (!t) return;
    t.die = die;
    t.entries = resizeEntries(t.entries, die);
  });
}

export function moveEventTable(id: string, delta: number) {
  st().changeLevel((l) => {
    const from = l.eventTables.findIndex((t) => t.id === id);
    const to = from + delta;
    if (from < 0 || to < 0 || to >= l.eventTables.length) return;
    const [t] = l.eventTables.splice(from, 1);
    l.eventTables.splice(to, 0, t);
  });
}

export function removeEventTable(id: string) {
  st().changeLevel((l) => {
    l.eventTables = l.eventTables.filter((t) => t.id !== id);
  });
}

/** Set the current level's background image. */
export function setBackground(bg: Background | null) {
  st().changeLevel((l) => {
    l.background = bg;
  });
}

// ---------- Levels ----------

export function addLevel(): string {
  const level = createLevel();
  st().change((d) => {
    d.levels.push(level);
  });
  st().setLevel(level.id);
  return level.id;
}

/** Delete a level with its rooms and their links to other levels. The last level can't be deleted. */
export function deleteLevel(id: string): boolean {
  const s = st();
  if (s.doc.levels.length <= 1) return false;
  const index = s.doc.levels.findIndex((l) => l.id === id);
  if (index < 0) return false;
  const gone = new Set(s.doc.levels[index].rooms.map((r) => r.id));
  if (s.levelId === id) s.setLevel(s.doc.levels[index === 0 ? 1 : index - 1].id);
  st().change((d) => {
    d.levels = d.levels.filter((l) => l.id !== id);
    d.levelLinks = d.levelLinks.filter((x) => !gone.has(x.from) && !gone.has(x.to));
  });
  return true;
}

/** Move a level up (-1) or down (+1); room numbers follow the new order. */
/** Move a level to position n (1 is the first level). */
export function setLevelNumber(id: string, n: number) {
  st().change(
    (d) => {
      const from = d.levels.findIndex((l) => l.id === id);
      const to = Math.max(0, Math.min(d.levels.length - 1, Math.round(n) - 1));
      if (from < 0 || to === from) return;
      const [level] = d.levels.splice(from, 1);
      d.levels.splice(to, 0, level);
    },
    { key: `lnum:${id}` },
  );
}

export function moveLevel(id: string, delta: number) {
  st().change((d) => {
    const from = d.levels.findIndex((l) => l.id === id);
    const to = from + delta;
    if (from < 0 || to < 0 || to >= d.levels.length) return;
    const [level] = d.levels.splice(from, 1);
    d.levels.splice(to, 0, level);
  });
}

export function updateLevel(id: string, patch: Partial<Pick<Level, 'name' | 'intro'>>, key?: string) {
  st().change(
    (d) => {
      const l = d.levels.find((x) => x.id === id);
      if (l) Object.assign(l, patch);
    },
    { key },
  );
}

// ---------- Links between levels ----------

export function levelLinkExists(doc: MapDoc, a: string, b: string): boolean {
  return doc.levelLinks.some((x) => (x.from === a && x.to === b) || (x.from === b && x.to === a));
}

/** Link two rooms on different levels. Returns null for duplicates and same-level pairs. */
export function addLevelLink(from: string, to: string, label = ''): string | null {
  const { doc } = st();
  const index = roomIndex(doc);
  const a = index.get(from);
  const b = index.get(to);
  if (!a || !b || a.level.id === b.level.id || levelLinkExists(doc, from, to)) return null;
  const id = newId();
  st().change((d) => {
    d.levelLinks.push({ id, from, to, label: label.trim() });
  });
  return id;
}

export function updateLevelLink(id: string, label: string) {
  st().change(
    (d) => {
      const x = d.levelLinks.find((l) => l.id === id);
      if (x) x.label = label;
    },
    { key: `llabel:${id}` },
  );
}

export function removeLevelLink(id: string) {
  st().change((d) => {
    d.levelLinks = d.levelLinks.filter((l) => l.id !== id);
  });
}

/** Show a room: switch to its level, select it and centre it in the view. */
export function goToRoom(roomId: string) {
  const info = roomIndex(st().doc).get(roomId);
  if (!info) return;
  st().setLevel(info.level.id);
  st().select({ kind: 'room', id: roomId });
  const canvas = document.querySelector('.map-canvas');
  if (!canvas) return;
  const { view } = st();
  const p = labelPoint(info.room);
  st().setView({ ...view, x: canvas.clientWidth / 2 - p.x * view.zoom, y: canvas.clientHeight / 2 - p.y * view.zoom });
}
