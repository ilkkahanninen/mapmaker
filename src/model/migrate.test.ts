import { describe, expect, it } from 'vitest';
import { normalizeDoc } from './migrate';

const rect = (id: string) => ({ id, shape: 'rect', x: 0, y: 0, w: 10, h: 10, name: id, description: '' });

describe('normalizeDoc', () => {
  it('upgrades a single-map v1 document to one level', () => {
    const bg = { dataUrl: 'data:,', width: 10, height: 10, x: 0, y: 0, scale: 1, opacity: 1, locked: false };
    const doc = normalizeDoc({
      version: 1,
      title: 'The Iron Coral',
      intro: 'Metallic and coraline.',
      rooms: [rect('a'), rect('b')],
      corridors: [{ id: 'c', from: 'a', to: 'b', width: 20, waypoints: [], label: '' }],
      scribbles: [],
      stamps: [{ id: 's', kind: 'door', x: 0, y: 0, rotation: 0, scale: 1 }],
      background: bg,
      settings: { startNumber: 0 },
    });
    expect(doc.version).toBe(2);
    expect(doc.title).toBe('The Iron Coral');
    expect(doc.levels).toHaveLength(1);
    expect(doc.levels[0]).toMatchObject({ name: '', intro: 'Metallic and coraline.', background: bg });
    expect(doc.levels[0].rooms.map((r) => r.id)).toEqual(['a', 'b']);
    expect(doc.levels[0].corridors).toHaveLength(1);
    expect(doc.levels[0].stamps).toHaveLength(1);
    expect(doc.levelLinks).toEqual([]);
    expect(doc.settings.startNumber).toBe(0);
    expect(doc.settings.paperColor).toBeTruthy();
  });

  it('keeps only links between existing rooms on different levels', () => {
    const doc = normalizeDoc({
      version: 2,
      title: 'x',
      levels: [
        { id: 'l1', rooms: [rect('a'), rect('b')] },
        { id: 'l2', rooms: [rect('c')] },
      ],
      levelLinks: [
        { id: 'ok', from: 'a', to: 'c', label: 'Stairs' },
        { id: 'same-level', from: 'a', to: 'b', label: '' },
        { id: 'dangling', from: 'a', to: 'zzz', label: '' },
      ],
    });
    expect(doc.levelLinks.map((l) => l.id)).toEqual(['ok']);
    expect(doc.levels[1]).toMatchObject({ name: '', intro: '', corridors: [], background: null });
  });

  it('gives older rooms an empty adversary list and tidies saved adversaries', () => {
    const doc = normalizeDoc({
      version: 2,
      levels: [
        {
          id: 'l1',
          rooms: [rect('a'), { ...rect('b'), adversaries: [{ id: 'x', name: 'Pulsing Sac', stats: 'STR 2' }] }],
        },
      ],
    });
    expect(doc.levels[0].rooms[0].adversaries).toEqual([]);
    expect(doc.levels[0].rooms[1].adversaries).toEqual([
      { id: 'x', name: 'Pulsing Sac', stats: 'STR 2', description: '', abilities: '' },
    ]);
  });

  it('gives older levels no event tables and fits saved tables to their die', () => {
    const doc = normalizeDoc({
      version: 2,
      levels: [
        { id: 'old', rooms: [] },
        {
          id: 'new',
          rooms: [],
          eventTables: [
            { id: 't1', title: 'Random events', die: 4, entries: ['Encounter', 'Clue'] },
            { id: 't2', die: 7, entries: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 42] },
          ],
        },
      ],
    });
    expect(doc.levels[0].eventTables).toEqual([]);
    const [t1, t2] = doc.levels[1].eventTables;
    expect(t1).toEqual({ id: 't1', title: 'Random events', trigger: '', die: 4, entries: ['Encounter', 'Clue', '', ''] });
    expect(t2.die).toBe(6);
    expect(t2.entries).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
  });

  it('gives older corridors no features and drops features that point at other rooms', () => {
    const doc = normalizeDoc({
      version: 2,
      levels: [
        {
          id: 'l1',
          rooms: [rect('a'), rect('b')],
          corridors: [
            { id: 'old', from: 'a', to: 'b', width: 20, waypoints: [], label: '' },
            { id: 'new', from: 'a', to: 'b', width: 20, waypoints: [], label: '', doors: ['b', 'zz', 'a', 'b'], stairsTop: 'zz', oneWayTo: 'a' },
            { id: 'ends', from: 'a', to: 'b', width: 20, waypoints: [], label: '', fromAnchor: { u: 0.25, v: 1 }, toAnchor: { u: 2, v: 0.5 } },
            { id: 'locks', from: 'a', to: 'b', width: 20, waypoints: [], label: '', doors: ['b'], lockedDoors: ['a', 'b', 'zz'] },
          ],
        },
      ],
    });
    const [old, saved, ends, locks] = doc.levels[0].corridors;
    expect(old).toMatchObject({ doors: [], lockedDoors: [], stairsTop: null, oneWayTo: null, fromAnchor: null, toAnchor: null });
    expect(locks).toMatchObject({ doors: ['b'], lockedDoors: ['b'] }); // only doors that exist can be locked
    expect(ends).toMatchObject({ fromAnchor: { u: 0.25, v: 1 }, toAnchor: null });
    expect(saved).toMatchObject({ doors: ['a', 'b'], stairsTop: null, oneWayTo: 'a' });
  });

  it('always has at least one level', () => {
    expect(normalizeDoc({ version: 2, levels: [] }).levels).toHaveLength(1);
  });

  it('rejects other files', () => {
    expect(() => normalizeDoc(null)).toThrow();
    expect(() => normalizeDoc({ version: 99 })).toThrow();
  });
});
