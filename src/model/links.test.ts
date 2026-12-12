import { describe, expect, it } from 'vitest';
import { firstNumber, levelLabel, levelLinkArrows, roomLinks, roomNumber, roomTitle } from './links';
import { createEmptyDoc, createLevel, type MapDoc, type RectRoom } from './types';

const room = (id: string, x: number, y: number, name = ''): RectRoom => ({
  id,
  shape: 'rect',
  x,
  y,
  w: 40,
  h: 40,
  name,
  description: '',
  adversaries: [],
});

/**
 * Level 1:  a  b      Level 2:  d  e
 *           c
 */
function sample(): MapDoc {
  const doc = createEmptyDoc();
  const l1 = doc.levels[0];
  l1.rooms = [room('a', 0, 0, 'The Pit'), room('b', 200, 0, 'Alcove'), room('c', 0, 200)];
  l1.corridors = [
    { id: 'ab', from: 'a', to: 'b', width: 20, fromAnchor: null, toAnchor: null, waypoints: [], label: 'Crawlway', doors: [], lockedDoors: [], stairsTop: null, oneWayTo: null },
    // Leaves c going right before turning up to a.
    { id: 'ca', from: 'c', to: 'a', width: 20, fromAnchor: null, toAnchor: null, waypoints: [{ x: 120, y: 220 }, { x: 120, y: 20 }], label: '', doors: [], lockedDoors: [], stairsTop: null, oneWayTo: null },
  ];
  const l2 = createLevel('The Undercroft');
  l2.rooms = [room('d', 0, 0, 'Cellar'), room('e', 200, 0)];
  doc.levels.push(l2);
  doc.levelLinks = [{ id: 'ad', from: 'a', to: 'd', label: 'Chute' }];
  return doc;
}

describe('numbering', () => {
  it('runs on continuously across levels', () => {
    const doc = sample();
    expect(['a', 'b', 'c', 'd', 'e'].map((id) => roomNumber(doc, id))).toEqual([1, 2, 3, 4, 5]);
    expect(firstNumber(doc, doc.levels[1].id)).toBe(4);
  });

  it('respects the start number', () => {
    const doc = sample();
    doc.settings.startNumber = 0;
    expect(roomNumber(doc, 'a')).toBe(0);
    expect(roomNumber(doc, 'd')).toBe(3);
  });

  it('follows the level order', () => {
    const doc = sample();
    doc.levels.reverse();
    expect(roomNumber(doc, 'd')).toBe(1);
    expect(roomNumber(doc, 'a')).toBe(3);
  });

  it('titles rooms and levels', () => {
    const doc = sample();
    expect(roomTitle(doc, doc.levels[0].rooms[0])).toBe('1: The Pit');
    expect(roomTitle(doc, doc.levels[0].rooms[2])).toBe('3');
    expect(levelLabel(doc, doc.levels[0])).toBe('Level 1');
    expect(levelLabel(doc, doc.levels[1])).toBe('The Undercroft');
  });
});

describe('roomLinks', () => {
  it('lists corridors and level links in number order with arrows', () => {
    const links = roomLinks(sample(), 'a');
    expect(links.map((l) => [l.kind, l.number, l.arrow, l.label])).toEqual([
      ['corridor', 2, '→', 'Crawlway'],
      // The corridor to c leaves a toward its last bend point (to the right).
      ['corridor', 3, '→', ''],
      ['level', 4, '⇊', 'Chute'],
    ]);
  });

  it('points up from the lower level', () => {
    const links = roomLinks(sample(), 'd');
    expect(links).toHaveLength(1);
    expect(links[0]).toMatchObject({ kind: 'level', number: 1, arrow: '⇈', label: 'Chute' });
    expect(links[0].level.name).toBe('');
  });

  it('flips the level arrows when levels are reordered', () => {
    const doc = sample();
    doc.levels.reverse();
    expect(roomLinks(doc, 'a').find((l) => l.kind === 'level')?.arrow).toBe('⇈');
    expect(roomLinks(doc, 'd')[0].arrow).toBe('⇊');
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

  it('summarises level-link arrows for the editor badge', () => {
    const doc = sample();
    doc.levels.push(createLevel());
    doc.levels[2].rooms = [room('f', 0, 0)];
    doc.levelLinks.push({ id: 'df', from: 'd', to: 'f', label: '' });
    expect(levelLinkArrows(doc, 'a')).toBe('⇊');
    expect(levelLinkArrows(doc, 'd')).toBe('⇈⇊');
    expect(levelLinkArrows(doc, 'b')).toBe('');
  });
});

describe('corridor features in the key', () => {
  it('describe doors, stairs and one-way passages from each room', () => {
    const doc = sample();
    const ab = doc.levels[0].corridors[0];
    ab.doors = ['b'];
    ab.stairsTop = 'b';
    ab.oneWayTo = 'a';
    const fromA = roomLinks(doc, 'a').find((l) => l.id === 'ab')!;
    const fromB = roomLinks(doc, 'b').find((l) => l.id === 'ab')!;
    expect(fromA.features).toEqual(['door', 'stairs up', 'one-way in']);
    expect(fromB.features).toEqual(['door', 'stairs down', 'one-way out']);
    ab.doors = ['a', 'b'];
    expect(roomLinks({ ...doc }, 'a').find((l) => l.id === 'ab')!.features[0]).toBe('doors');
  });

  it('say which doors are locked in the key', () => {
    const doc = sample();
    const ab = doc.levels[0].corridors[0];
    ab.doors = ['a'];
    ab.lockedDoors = ['a'];
    expect(roomLinks(doc, 'b').find((l) => l.id === 'ab')!.features).toEqual(['locked door']);
  });

  it('say "door" when a short corridor shows only one of its two doors', () => {
    const doc = sample();
    (doc.levels[0].rooms[1] as RectRoom).x = 44; // Alcove right next to The Pit (a is 40 wide)
    doc.levels[0].corridors[0].doors = ['a', 'b'];
    expect(roomLinks(doc, 'a').find((l) => l.id === 'ab')!.features).toEqual(['door']);
    (doc.levels[0].rooms[1] as RectRoom).x = 80;
    expect(roomLinks({ ...doc }, 'a').find((l) => l.id === 'ab')!.features).toEqual(['doors']);
  });

  it('are empty for plain corridors and links to other levels', () => {
    const doc = sample();
    for (const l of roomLinks(doc, 'a')) expect(l.features).toEqual([]);
  });
});

describe('corridor ends', () => {
  it('give the arrow the direction the corridor really leaves in', () => {
    const doc = createEmptyDoc();
    const l = doc.levels[0];
    const hall = { ...room('h', 0, 0, 'Hall'), w: 400 };
    l.rooms = [hall, room('s', 360, 200, 'Side')];
    const c = { id: 'hs', from: 'h', to: 's', width: 20, fromAnchor: null, toAnchor: null, waypoints: [], label: '', doors: [], lockedDoors: [], stairsTop: null, oneWayTo: null };
    l.corridors = [c];
    expect(roomLinks(doc, 'h')[0].arrow).toBe('↘');
    l.corridors = [{ ...c, fromAnchor: { u: 0.95, v: 0.5 } }];
    expect(roomLinks(doc, 'h')[0].arrow).toBe('↓');
    expect(roomLinks(doc, 's')[0].arrow).toBe('↑');
  });
});
