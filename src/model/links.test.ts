import { describe, expect, it } from 'vitest';
import { roomLinks, roomNumber, roomTitle } from './links';
import { createEmptyDoc, type MapDoc, type RectRoom } from './types';

const room = (id: string, x: number, y: number, name = ''): RectRoom => ({
  id,
  shape: 'rect',
  x,
  y,
  w: 40,
  h: 40,
  name,
  description: '',
});

function sample(): MapDoc {
  const doc = createEmptyDoc();
  //   a  b
  //   c
  doc.rooms = [room('a', 0, 0, 'The Pit'), room('b', 200, 0, 'Alcove'), room('c', 0, 200)];
  doc.corridors = [
    { id: 'ab', from: 'a', to: 'b', width: 20, waypoints: [], label: 'Crawlway' },
    // Leaves c going right before turning up to a.
    { id: 'ca', from: 'c', to: 'a', width: 20, waypoints: [{ x: 120, y: 220 }, { x: 120, y: 20 }], label: '' },
  ];
  return doc;
}

describe('links', () => {
  it('numbers rooms by position', () => {
    const doc = sample();
    expect(roomNumber(doc, 'a')).toBe(1);
    expect(roomNumber(doc, 'c')).toBe(3);
    doc.settings.startNumber = 0;
    expect(roomNumber(doc, 'a')).toBe(0);
  });

  it('titles rooms with or without a name', () => {
    const doc = sample();
    expect(roomTitle(doc, doc.rooms[0])).toBe('1: The Pit');
    expect(roomTitle(doc, doc.rooms[2])).toBe('3');
  });

  it('lists linked rooms in number order with arrows', () => {
    const doc = sample();
    const links = roomLinks(doc, 'a');
    expect(links.map((l) => [l.number, l.arrow, l.corridor.label])).toEqual([
      [2, '→', 'Crawlway'],
      // The corridor to c leaves a toward its last bend point (to the right).
      [3, '→', ''],
    ]);
  });

  it('uses the first bend point for the from side', () => {
    const links = roomLinks(sample(), 'c');
    expect(links).toHaveLength(1);
    expect(links[0].arrow).toBe('→');
    expect(links[0].room.id).toBe('a');
  });

  it('points straight at the other room when there are no bends', () => {
    expect(roomLinks(sample(), 'b')[0].arrow).toBe('←');
  });
});
