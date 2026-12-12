import { labelPoint } from './geometry';
import type { Room } from './types';

export type RoomMarker =
  | { type: 'link'; dir: 'up' | 'down'; x: number; y: number; w: number; h: number }
  | { type: 'adversary'; id: string; x: number; y: number; r: number };

/**
 * Editor-only markers in a row centred below a room's number: its links to other levels
 * (up, then down), then one token per adversary in the room's order.
 */
export function roomMarkers(room: Room, links: { up: boolean; down: boolean }, numberSize: number): RoomMarker[] {
  const p = labelPoint(room);
  const r = numberSize * 0.36;
  const gap = r * 0.4;
  const linkW = r * 2.9;
  const items: ({ type: 'link'; dir: 'up' | 'down' } | { type: 'adversary'; id: string })[] = [
    ...(links.up ? [{ type: 'link' as const, dir: 'up' as const }] : []),
    ...(links.down ? [{ type: 'link' as const, dir: 'down' as const }] : []),
    ...room.adversaries.map((a) => ({ type: 'adversary' as const, id: a.id })),
  ];
  if (!items.length) return [];
  const widths = items.map((it) => (it.type === 'link' ? linkW : 2 * r));
  const total = widths.reduce((a, b) => a + b, 0) + gap * (items.length - 1);
  // The number is centred on the label point; its digits reach about 0.35em below it.
  const y = p.y + numberSize * 0.5 + r;
  let x = p.x - total / 2;
  return items.map((it, i) => {
    const w = widths[i];
    const cx = x + w / 2;
    x += w + gap;
    return it.type === 'link' ? { type: 'link', dir: it.dir, x: cx, y, w, h: 2 * r } : { type: 'adversary', id: it.id, x: cx, y, r };
  });
}

/** The letter on an adversary's token: the first letter or digit of its name, or ? */
export function adversaryInitial(name: string): string {
  return name.match(/[\p{L}\p{N}]/u)?.[0].toUpperCase() ?? '?';
}
