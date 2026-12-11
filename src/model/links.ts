import { direction8, labelPoint } from './geometry';
import type { Corridor, MapDoc, Pt, Room } from './types';

export function roomNumber(doc: MapDoc, roomId: string): number {
  const i = doc.rooms.findIndex((r) => r.id === roomId);
  return i < 0 ? -1 : i + doc.settings.startNumber;
}

export function roomTitle(doc: MapDoc, room: Room): string {
  const n = roomNumber(doc, room.id);
  return room.name.trim() ? `${n}: ${room.name.trim()}` : `${n}`;
}

/** Centre of room A, the bend points, then centre of room B. */
export function corridorPoints(doc: MapDoc, c: Corridor): Pt[] | null {
  const a = doc.rooms.find((r) => r.id === c.from);
  const b = doc.rooms.find((r) => r.id === c.to);
  if (!a || !b) return null;
  return [labelPoint(a), ...c.waypoints, labelPoint(b)];
}

export interface RoomLink {
  corridor: Corridor;
  room: Room;
  number: number;
  arrow: string;
}

/** Rooms connected to the given room, sorted by number, with the direction the corridor leaves in. */
export function roomLinks(doc: MapDoc, roomId: string): RoomLink[] {
  const self = doc.rooms.find((r) => r.id === roomId);
  if (!self) return [];
  const origin = labelPoint(self);
  const links: RoomLink[] = [];
  for (const c of doc.corridors) {
    let otherId: string;
    let toward: Pt | undefined;
    if (c.from === roomId) {
      otherId = c.to;
      toward = c.waypoints[0];
    } else if (c.to === roomId) {
      otherId = c.from;
      toward = c.waypoints[c.waypoints.length - 1];
    } else continue;
    const other = doc.rooms.find((r) => r.id === otherId);
    if (!other) continue;
    links.push({
      corridor: c,
      room: other,
      number: roomNumber(doc, other.id),
      arrow: direction8(origin, toward ?? labelPoint(other)),
    });
  }
  return links.sort((a, b) => a.number - b.number);
}
