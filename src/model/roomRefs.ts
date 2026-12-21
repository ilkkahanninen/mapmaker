import { roomIndex, roomTitle } from './links';
import type { MapDoc, Room } from './types';

/**
 * Mentions of other rooms in descriptions, wiki style. They are stored with the room's id,
 * `[[#id]]`, so they follow the room when it is renumbered or renamed. The text field shows
 * them by number, `[[12]]`, and the preview and print show the room's title, "12: Cellar".
 */
const STORED = /\[\[#([^\]\s]+)\]\]/g;
const TYPED = /\[\[(\d+)\]\]/g;

/** Stored text → the text shown in the field: `[[#id]]` → `[[12]]` (`[[?]]` for a deleted room). */
export function refsToDisplay(text: string, doc: MapDoc): string {
  if (!text.includes('[[#')) return text;
  const index = roomIndex(doc);
  return text.replace(STORED, (_, id: string) => `[[${index.get(id)?.number ?? '?'}]]`);
}

/** Text typed in the field → stored text: `[[12]]` → `[[#id]]` when there is a room 12. */
export function refsFromDisplay(text: string, doc: MapDoc): string {
  if (!text.includes('[[')) return text;
  const byNumber = new Map([...roomIndex(doc).values()].map((i) => [i.number, i.room.id]));
  return text.replace(TYPED, (m, n: string) => {
    const id = byNumber.get(Number(n));
    return id ? `[[#${id}]]` : m;
  });
}

const escape = (s: string) => s.replace(/[&<>"'*_`[\]~\\|]/g, (c) => `&#${c.charCodeAt(0)};`);

/** Markdown with mentions turned into spans naming the rooms (rendered, never edited). With `links`, a
    mention is a link to the room, as in the editor, where a press on it goes there. */
export function refsToMarkdown(text: string, doc: MapDoc, links = false): string {
  if (!text.includes('[[')) return text;
  const index = roomIndex(doc);
  const byNumber = new Map([...index.values()].map((i) => [i.number, i.room]));
  const span = (room: Room | undefined) =>
    room
      ? links
        ? `<a class="room-ref" href="#map-pane" data-room="${escape(room.id)}">${escape(roomTitle(doc, room))}</a>`
        : `<span class="room-ref" data-room="${escape(room.id)}">${escape(roomTitle(doc, room))}</span>`
      : '<span class="room-ref missing">?</span>';
  return text
    .replace(STORED, (_, id: string) => span(index.get(id)?.room))
    .replace(TYPED, (_, n: string) => span(byNumber.get(Number(n))));
}

/** Rooms mentioned in a text that no longer exist. */
export function missingRefs(text: string, doc: MapDoc): number {
  if (!text.includes('[[#')) return 0;
  const index = roomIndex(doc);
  return [...text.matchAll(STORED)].filter((m) => !index.has(m[1])).length;
}

/**
 * While typing a mention: the query after an open `[[` just before the caret, and where the
 * `[[` starts. Null when the caret isn't in an unfinished mention.
 */
export function mentionAt(text: string, caret: number): { start: number; query: string } | null {
  const m = text.slice(0, caret).match(/\[\[([^\[\]\n]{0,40})$/);
  if (!m) return null;
  return { start: caret - m[0].length, query: m[1] };
}

/** Rooms to offer for a mention: number prefix or name match, in numbering order. */
export function roomSuggestions(doc: MapDoc, query: string, exclude?: string, limit = 8): { id: string; number: number; title: string }[] {
  const q = query.trim().toLowerCase();
  const out: { id: string; number: number; title: string }[] = [];
  for (const { room, number } of roomIndex(doc).values()) {
    if (room.id === exclude) continue;
    const title = roomTitle(doc, room);
    if (q && !String(number).startsWith(q) && !room.name.toLowerCase().includes(q)) continue;
    out.push({ id: room.id, number, title });
  }
  out.sort((a, b) => a.number - b.number);
  return out.slice(0, limit);
}
