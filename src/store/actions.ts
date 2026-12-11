import type { Draft } from 'immer';
import { movedRoom } from '../model/geometry';
import {
  newId,
  type Background,
  type Corridor,
  type MapDoc,
  type Pt,
  type Room,
  type StampKind,
  type StrokePoint,
} from '../model/types';
import { useStore, type Selection } from './store';

const st = () => useStore.getState();

function findRoom(d: Draft<MapDoc>, id: string) {
  return d.rooms.find((r) => r.id === id);
}

export function addRectRoom(x: number, y: number, w: number, h: number): string {
  const id = newId();
  st().change((d) => {
    d.rooms.push({ id, shape: 'rect', x, y, w, h, name: '', description: '' });
  });
  st().select({ kind: 'room', id });
  useStore.setState({ focusName: id });
  return id;
}

export function addPolyRoom(points: Pt[]): string {
  const id = newId();
  st().change((d) => {
    d.rooms.push({ id, shape: 'polygon', points: points.map((p) => ({ ...p })), name: '', description: '' });
  });
  st().select({ kind: 'room', id });
  useStore.setState({ focusName: id });
  return id;
}

export function deleteRoom(d: Draft<MapDoc>, id: string) {
  d.rooms = d.rooms.filter((r) => r.id !== id);
  d.corridors = d.corridors.filter((c) => c.from !== id && c.to !== id);
}

export function deleteSelection() {
  const sel = st().selection;
  if (!sel) return;
  const { kind, id } = sel;
  st().change((d) => {
    if (kind === 'room') deleteRoom(d, id);
    else if (kind === 'corridor') d.corridors = d.corridors.filter((c) => c.id !== id);
    else if (kind === 'stamp') d.stamps = d.stamps.filter((s) => s.id !== id);
    else d.scribbles = d.scribbles.filter((s) => s.id !== id);
  });
  st().select(null);
}

/** Move a room to the position that gives it number n. */
export function setRoomNumber(id: string, n: number) {
  st().change((d) => {
    const from = d.rooms.findIndex((r) => r.id === id);
    if (from < 0) return;
    const to = Math.max(0, Math.min(d.rooms.length - 1, Math.round(n) - d.settings.startNumber));
    if (to === from) return;
    const [room] = d.rooms.splice(from, 1);
    d.rooms.splice(to, 0, room);
  });
}

export function moveRoomOrder(id: string, delta: number) {
  const { doc } = st();
  const i = doc.rooms.findIndex((r) => r.id === id);
  if (i < 0) return;
  setRoomNumber(id, i + delta + doc.settings.startNumber);
}

export function convertToPolygon(id: string) {
  st().change((d) => {
    const i = d.rooms.findIndex((r) => r.id === id);
    const r = d.rooms[i];
    if (!r || r.shape !== 'rect') return;
    d.rooms[i] = {
      id: r.id,
      name: r.name,
      description: r.description,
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

export function corridorExists(doc: MapDoc, a: string, b: string): boolean {
  return doc.corridors.some((c) => (c.from === a && c.to === b) || (c.from === b && c.to === a));
}

export function addCorridor(from: string, to: string): string | null {
  const { doc } = st();
  if (from === to || corridorExists(doc, from, to)) return null;
  const id = newId();
  const corridor: Corridor = { id, from, to, width: doc.settings.corridorWidth, waypoints: [], label: '' };
  st().change((d) => {
    d.corridors.push(corridor);
  });
  st().select({ kind: 'corridor', id });
  return id;
}

export function addStamp(kind: StampKind, p: Pt): string {
  const id = newId();
  st().change((d) => {
    d.stamps.push({ id, kind, x: p.x, y: p.y, rotation: 0, scale: 1 });
  });
  st().select({ kind: 'stamp', id });
  return id;
}

export function addScribble(points: StrokePoint[], size: number, color: string): string {
  const id = newId();
  st().change((d) => {
    d.scribbles.push({ id, points, size, color });
  });
  return id;
}

function translateDraft(d: Draft<MapDoc>, sel: NonNullable<Selection>, dx: number, dy: number) {
  if (sel.kind === 'room') {
    const i = d.rooms.findIndex((r) => r.id === sel.id);
    if (i >= 0) d.rooms[i] = movedRoom(d.rooms[i] as Room, dx, dy);
  } else if (sel.kind === 'stamp') {
    const s = d.stamps.find((x) => x.id === sel.id);
    if (s) {
      s.x += dx;
      s.y += dy;
    }
  } else if (sel.kind === 'scribble') {
    const s = d.scribbles.find((x) => x.id === sel.id);
    if (s) s.points = s.points.map(([x, y, p]) => [x + dx, y + dy, p]);
  } else {
    const c = d.corridors.find((x) => x.id === sel.id);
    if (c) c.waypoints = c.waypoints.map((p) => ({ x: p.x + dx, y: p.y + dy }));
  }
}

export function nudgeSelection(dx: number, dy: number) {
  const sel = st().selection;
  if (!sel) return;
  st().change((d) => translateDraft(d, sel, dx, dy), { key: `nudge:${sel.id}` });
}

export function duplicateSelection() {
  const { selection: sel, doc } = st();
  if (!sel) return;
  const id = newId();
  const OFFSET = 20;
  if (sel.kind === 'room') {
    const r = doc.rooms.find((x) => x.id === sel.id);
    if (!r) return;
    st().change((d) => {
      d.rooms.push({ ...movedRoom(r, OFFSET, OFFSET), id });
    });
  } else if (sel.kind === 'stamp') {
    const s = doc.stamps.find((x) => x.id === sel.id);
    if (!s) return;
    st().change((d) => {
      d.stamps.push({ ...s, id, x: s.x + OFFSET, y: s.y + OFFSET });
    });
  } else if (sel.kind === 'scribble') {
    const s = doc.scribbles.find((x) => x.id === sel.id);
    if (!s) return;
    st().change((d) => {
      d.scribbles.push({ ...s, id, points: s.points.map(([x, y, p]) => [x + OFFSET, y + OFFSET, p]) });
    });
  } else return;
  st().select({ kind: sel.kind, id });
}

export function updateRoom(id: string, patch: Partial<Pick<Room, 'name' | 'description'>>, key?: string) {
  st().change((d) => {
    const r = findRoom(d, id);
    if (r) Object.assign(r, patch);
  }, { key });
}

export function setBackground(bg: Background | null) {
  st().change((d) => {
    d.background = bg;
  });
}
