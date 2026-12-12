import { missingRefs } from './roomRefs';
import type { MapDoc, Room } from './types';

/** What a room is missing for a complete key entry. Shown as an editor notice, never printed. */
export function roomNotices(room: Room, doc?: MapDoc): string[] {
  const notices: string[] = [];
  if (!room.name.trim()) notices.push('Missing title');
  if (!room.description.trim()) notices.push('Missing description');
  if (doc && missingRefs(room.description, doc)) notices.push('Mentions a deleted room');
  return notices;
}

/** Where a room's notice mark sits: a circle just left of the room number. */
export function noticeAnchor(label: { x: number; y: number }, number: number, numberSize: number) {
  const r = numberSize * 0.34;
  // Courier Prime digits are 0.6em wide; the number is centred on the label point.
  const halfNumber = String(number).length * 0.3 * numberSize;
  return { x: label.x - halfNumber - numberSize * 0.14 - r, y: label.y, r };
}
