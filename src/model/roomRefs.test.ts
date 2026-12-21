import { describe, expect, it } from 'vitest';
import { roomNotices } from './notices';
import { mentionAt, missingRefs, refsFromDisplay, refsToDisplay, refsToMarkdown, roomSuggestions } from './roomRefs';
import { createEmptyDoc, type MapDoc, type RectRoom } from './types';

const room = (id: string, name: string, description = ''): RectRoom => ({
  id,
  name,
  description,
  adversaries: [],
  shape: 'rect',
  x: 0,
  y: 0,
  w: 50,
  h: 50,
});

function doc(): MapDoc {
  const d = createEmptyDoc();
  d.levels[0].rooms = [room('a', 'The Pit'), room('b', 'Great Hall'), room('c', '<Cellar> *wet*')];
  return d;
}

describe('room mentions', () => {
  it('are stored by id and shown by number, following renumbering', () => {
    const d = doc();
    const stored = refsFromDisplay('Stairs to [[2]] and [[9]].', d);
    expect(stored).toBe('Stairs to [[#b]] and [[9]].');
    expect(refsToDisplay(stored, d)).toBe('Stairs to [[2]] and [[9]].');
    // Great Hall becomes room 1.
    d.levels[0].rooms = [d.levels[0].rooms[1], d.levels[0].rooms[0], d.levels[0].rooms[2]];
    expect(refsToDisplay(stored, { ...d })).toBe('Stairs to [[1]] and [[9]].');
  });

  it('round-trip unchanged, so typing in the field keeps the caret', () => {
    const d = doc();
    for (const t of ['[[', '[[2', '[[2]', '[[2]]', 'x [[3]] y [[?]] [[ 2 ]]']) {
      expect(refsToDisplay(refsFromDisplay(t, d), d)).toBe(t);
    }
  });

  it('render as the room title, escaped, or ? for a deleted room', () => {
    const d = doc();
    expect(refsToMarkdown('See [[#b]].', d)).toBe('See <span class="room-ref" data-room="b">2: Great Hall</span>.');
    expect(refsToMarkdown('[[#c]]', d)).toBe(
      '<span class="room-ref" data-room="c">3: &#60;Cellar&#62; &#42;wet&#42;</span>',
    );
    expect(refsToMarkdown('[[#gone]]', d)).toBe('<span class="room-ref missing">?</span>');
    expect(missingRefs('[[#gone]] [[#a]] [[#x]]', d)).toBe(2);
  });

  it('render as links to the rooms in the editor', () => {
    const d = doc();
    expect(refsToMarkdown('See [[#b]].', d, true)).toBe(
      'See <a class="room-ref" href="#map-pane" data-room="b">2: Great Hall</a>.',
    );
    expect(refsToMarkdown('[[#gone]]', d, true)).toBe('<span class="room-ref missing">?</span>');
  });

  it('give a notice for a deleted room', () => {
    const d = doc();
    expect(roomNotices(room('z', 'Z', 'To [[#gone]]'), d)).toEqual(['Mentions a deleted room']);
    expect(roomNotices(room('z', 'Z', 'To [[#a]]'), d)).toEqual([]);
  });

  it('are offered while typing after [[', () => {
    const d = doc();
    expect(mentionAt('See [[gre', 9)).toEqual({ start: 4, query: 'gre' });
    expect(mentionAt('See [[2]] x', 11)).toBeNull();
    expect(mentionAt('[[a\nb', 5)).toBeNull();
    expect(roomSuggestions(d, 'gre').map((s) => s.title)).toEqual(['2: Great Hall']);
    expect(roomSuggestions(d, '3').map((s) => s.id)).toEqual(['c']);
    expect(roomSuggestions(d, '', 'a').map((s) => s.id)).toEqual(['b', 'c']);
  });
});
