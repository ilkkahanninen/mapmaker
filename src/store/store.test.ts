import { beforeEach, describe, expect, it } from 'vitest';
import { roomNumber } from '../model/links';
import { createEmptyDoc } from '../model/types';
import {
  addAdversary,
  addCorridor,
  addPolyRoom,
  duplicateAdversary,
  transferAdversary,
  centreCorridorEnds,
  deletePolygonPoint,
  removeCorridorBend,
  straightenCorridor,
  addEventTable,
  addLevel,
  addLevelLink,
  addRectRoom,
  addScribble,
  addStamp,
  convertToPolygon,
  deleteLevel,
  deleteSelection,
  duplicateSelection,
  moveAdversary,
  moveEventTable,
  moveLevel,
  setLevelNumber,
  moveRoomOrder,
  nudgeSelection,
  removeAdversary,
  removeEventTable,
  removeLevelLink,
  restackStamp,
  setCorridorDoor,
  setCorridorDoorLocked,
  setCorridorDoorState,
  setCorridorOneWay,
  setCorridorStairs,
  setCorridorWidth,
  setEventTableDie,
  updateAdversary,
  updateEventEntry,
  updateEventTable,
  updateRoom,
} from './actions';
import { currentLevel, useStore } from './store';

const st = () => useStore.getState();
const level = () => currentLevel(st());

beforeEach(() => {
  st().replaceDoc(createEmptyDoc(), false);
});

describe('rooms', () => {
  it('numbers rooms automatically and renumbers after a delete', () => {
    const a = addRectRoom(0, 0, 50, 50);
    const b = addRectRoom(100, 0, 50, 50);
    const c = addRectRoom(200, 0, 50, 50);
    expect([a, b, c].map((id) => roomNumber(st().doc, id))).toEqual([1, 2, 3]);
    st().select({ kind: 'room', id: a });
    deleteSelection();
    expect(roomNumber(st().doc, b)).toBe(1);
    expect(roomNumber(st().doc, c)).toBe(2);
  });

  it('reorders rooms within their level', () => {
    const a = addRectRoom(0, 0, 50, 50);
    const b = addRectRoom(100, 0, 50, 50);
    moveRoomOrder(b, -1);
    expect(roomNumber(st().doc, b)).toBe(1);
    expect(roomNumber(st().doc, a)).toBe(2);
    moveRoomOrder(b, -1); // already first
    expect(roomNumber(st().doc, b)).toBe(1);
  });

  it('removes corridors with their room and restores both on undo', () => {
    const a = addRectRoom(0, 0, 50, 50);
    const b = addRectRoom(100, 0, 50, 50);
    expect(addCorridor(a, b)).not.toBeNull();
    expect(addCorridor(b, a)).toBeNull(); // duplicate
    expect(addCorridor(a, a)).toBeNull(); // self-link
    st().select({ kind: 'room', id: a });
    deleteSelection();
    expect(level().corridors).toHaveLength(0);
    st().undo();
    expect(level().rooms).toHaveLength(2);
    expect(level().corridors).toHaveLength(1);
    st().redo();
    expect(level().corridors).toHaveLength(0);
  });
});

describe('history', () => {
  it('coalesces typing into one undo step', () => {
    const a = addRectRoom(0, 0, 50, 50);
    const before = st().past.length;
    for (const name of ['T', 'Th', 'The', 'The Pit']) updateRoom(a, { name }, `name:${a}`);
    expect(st().past.length).toBe(before + 1);
    st().undo();
    expect(level().rooms[0].name).toBe('');
  });

  it('records a drag as one step: checkpoint, then changes without history', () => {
    const a = addRectRoom(0, 0, 50, 50);
    const before = st().past.length;
    st().checkpoint();
    for (let i = 1; i <= 5; i++) {
      st().changeLevel(
        (l) => {
          const r = l.rooms[0];
          if (r.shape === 'rect') r.x = i * 10;
        },
        { history: false },
      );
    }
    expect(st().past.length).toBe(before + 1);
    st().undo();
    const r = level().rooms.find((x) => x.id === a);
    expect(r?.shape === 'rect' && r.x).toBe(0);
  });

  it('clears a selection that no longer exists after undo', () => {
    const a = addRectRoom(0, 0, 50, 50);
    expect(st().selection).toEqual({ kind: 'room', id: a });
    st().undo();
    expect(st().selection).toBeNull();
  });
});

describe('levels', () => {
  function twoLevels() {
    const l1 = st().levelId;
    const a = addRectRoom(0, 0, 50, 50);
    const b = addRectRoom(100, 0, 50, 50);
    const l2 = addLevel();
    const c = addRectRoom(0, 0, 50, 50);
    return { l1, l2, a, b, c };
  }

  it('adds a level, switches to it and numbers on from the level above', () => {
    const { l1, l2, c } = twoLevels();
    expect(l2).not.toBe(l1);
    expect(st().levelId).toBe(l2);
    expect(st().doc.levels[0].rooms).toHaveLength(2);
    expect(level().rooms.map((r) => r.id)).toEqual([c]);
    expect(roomNumber(st().doc, c)).toBe(3);
  });

  it('renumbers rooms when levels are reordered', () => {
    const { l2, a, c } = twoLevels();
    moveLevel(l2, -1);
    expect(roomNumber(st().doc, c)).toBe(1);
    expect(roomNumber(st().doc, a)).toBe(2);
  });

  it('links rooms on different levels only, once', () => {
    const { a, b, c } = twoLevels();
    expect(addLevelLink(a, b)).toBeNull(); // same level
    const id = addLevelLink(a, c, ' Chute ');
    expect(id).not.toBeNull();
    expect(addLevelLink(c, a)).toBeNull(); // duplicate
    expect(st().doc.levelLinks).toEqual([{ id, from: a, to: c, label: 'Chute' }]);
    removeLevelLink(id!);
    expect(st().doc.levelLinks).toEqual([]);
  });

  it('drops level links when a linked room is deleted', () => {
    const { a, c } = twoLevels();
    addLevelLink(a, c);
    st().select({ kind: 'room', id: c });
    deleteSelection();
    expect(st().doc.levelLinks).toEqual([]);
  });

  it('deletes a level with its links, but never the last one', () => {
    const { l1, l2, a, c } = twoLevels();
    addLevelLink(a, c);
    expect(deleteLevel(l2)).toBe(true);
    expect(st().doc.levels.map((l) => l.id)).toEqual([l1]);
    expect(st().doc.levelLinks).toEqual([]);
    expect(st().levelId).toBe(l1);
    expect(deleteLevel(l1)).toBe(false);
    // Undo brings the level back and shows it.
    st().undo();
    expect(st().doc.levels).toHaveLength(2);
    expect(st().levelId).toBe(l2);
  });

  it('undo switches to the level the change was made on', () => {
    const { l1, a } = twoLevels();
    // Back on level 1, edit a room, then go to level 2.
    st().setLevel(l1);
    updateRoom(a, { name: 'The Pit' });
    st().setLevel(st().doc.levels[1].id);
    st().undo();
    expect(st().levelId).toBe(l1);
    expect(level().rooms[0].name).toBe('');
  });

  it('remembers the view of each level', () => {
    const { l1, l2 } = twoLevels();
    st().setView({ x: 5, y: 6, zoom: 2 }); // on level 2
    st().setLevel(l1);
    st().setView({ x: 1, y: 2, zoom: 0.5 });
    st().setLevel(l2);
    expect(st().view).toEqual({ x: 5, y: 6, zoom: 2 });
    st().setLevel(l1);
    expect(st().view).toEqual({ x: 1, y: 2, zoom: 0.5 });
  });
});

describe('adversaries', () => {
  const advs = (roomId: string) => level().rooms.find((r) => r.id === roomId)!.adversaries;

  it('are added, edited, reordered and removed on their room', () => {
    const a = addRectRoom(0, 0, 50, 50);
    const x = addAdversary(a);
    const y = addAdversary(a);
    expect(advs(a).map((v) => v.id)).toEqual([x, y]);
    updateAdversary(a, x, { name: 'Pulsing Sac', stats: 'STR 2, DEX 2, WIL 10, 2 hp' });
    expect(advs(a)[0]).toMatchObject({ name: 'Pulsing Sac', stats: 'STR 2, DEX 2, WIL 10, 2 hp', abilities: '' });
    moveAdversary(a, y, -1);
    expect(advs(a).map((v) => v.id)).toEqual([y, x]);
    removeAdversary(a, y);
    expect(advs(a).map((v) => v.id)).toEqual([x]);
    st().undo();
    expect(advs(a)).toHaveLength(2);
  });

  it('coalesce typing per field into one undo step', () => {
    const a = addRectRoom(0, 0, 50, 50);
    const x = addAdversary(a);
    const before = st().past.length;
    for (const name of ['P', 'Pu', 'Pulsing']) updateAdversary(a, x, { name }, `adv:${x}:name`);
    expect(st().past.length).toBe(before + 1);
    st().undo();
    expect(advs(a)[0].name).toBe('');
  });

  it('go with their room when it is duplicated (with new ids) or converted to a polygon', () => {
    const a = addRectRoom(0, 0, 50, 50);
    const x = addAdversary(a);
    updateAdversary(a, x, { name: 'Crawling Carapace' });
    convertToPolygon(a);
    expect(advs(a)).toMatchObject([{ id: x, name: 'Crawling Carapace' }]);
    st().select({ kind: 'room', id: a });
    duplicateSelection();
    const copy = level().rooms[1];
    expect(copy.adversaries).toHaveLength(1);
    expect(copy.adversaries[0].name).toBe('Crawling Carapace');
    expect(copy.adversaries[0].id).not.toBe(x);
  });

  it('are removed with their room', () => {
    const a = addRectRoom(0, 0, 50, 50);
    addAdversary(a);
    st().select({ kind: 'room', id: a });
    deleteSelection();
    expect(level().rooms).toHaveLength(0);
  });
});

describe('event tables', () => {
  const tables = () => level().eventTables;

  it('start as a d6 with six empty rows and can be edited', () => {
    const t = addEventTable();
    expect(tables()).toEqual([{ id: t, title: 'Random events', trigger: '', die: 6, entries: ['', '', '', '', '', ''] }]);
    updateEventTable(t, { title: 'Encounters', trigger: 'New room, loitering or noise' });
    updateEventEntry(t, 0, 'Encounter');
    updateEventEntry(t, 1, 'Clue of nearby **Encounter**');
    updateEventEntry(t, 9, 'out of range'); // ignored
    expect(tables()[0]).toMatchObject({
      title: 'Encounters',
      trigger: 'New room, loitering or noise',
      entries: ['Encounter', 'Clue of nearby **Encounter**', '', '', '', ''],
    });
  });

  it('coalesce typing in a row into one undo step', () => {
    const t = addEventTable();
    const before = st().past.length;
    for (const text of ['E', 'En', 'Encounter']) updateEventEntry(t, 0, text, `evt:${t}:0`);
    expect(st().past.length).toBe(before + 1);
    st().undo();
    expect(tables()[0].entries[0]).toBe('');
  });

  it('resize with the die, and undo brings dropped rows back', () => {
    const t = addEventTable();
    for (let i = 0; i < 6; i++) updateEventEntry(t, i, `r${i + 1}`);
    setEventTableDie(t, 4);
    expect(tables()[0]).toMatchObject({ die: 4, entries: ['r1', 'r2', 'r3', 'r4'] });
    setEventTableDie(t, 8);
    expect(tables()[0]).toMatchObject({ die: 8, entries: ['r1', 'r2', 'r3', 'r4', '', '', '', ''] });
    st().undo();
    st().undo();
    expect(tables()[0]).toMatchObject({ die: 6, entries: ['r1', 'r2', 'r3', 'r4', 'r5', 'r6'] });
  });

  it('are reordered and removed', () => {
    const a = addEventTable();
    const b = addEventTable();
    moveEventTable(b, -1);
    expect(tables().map((t) => t.id)).toEqual([b, a]);
    removeEventTable(b);
    expect(tables().map((t) => t.id)).toEqual([a]);
  });

  it('belong to their own level', () => {
    const l1 = st().levelId;
    addEventTable();
    addLevel();
    expect(tables()).toEqual([]);
    addEventTable();
    addEventTable();
    st().setLevel(l1);
    expect(tables()).toHaveLength(1);
    expect(st().doc.levels[1].eventTables).toHaveLength(2);
  });
});

describe('corridor features', () => {
  it('start off, and doors, stairs and one-way can be set on either end', () => {
    const a = addRectRoom(0, 0, 50, 50);
    const b = addRectRoom(100, 0, 50, 50);
    const c = addCorridor(a, b)!;
    const get = () => level().corridors.find((x) => x.id === c)!;
    expect(get()).toMatchObject({ doors: [], stairsTop: null, oneWayTo: null });
    setCorridorDoor(c, b, true);
    setCorridorDoor(c, a, true);
    expect(get().doors).toEqual([a, b]);
    setCorridorDoor(c, b, false);
    expect(get().doors).toEqual([a]);
    setCorridorDoor(c, 'elsewhere', true);
    expect(get().doors).toEqual([a]);
    setCorridorStairs(c, b);
    setCorridorOneWay(c, a);
    expect(get()).toMatchObject({ stairsTop: b, oneWayTo: a });
    setCorridorStairs(c, 'elsewhere');
    expect(get().stairsTop).toBe(b);
    setCorridorStairs(c, null);
    setCorridorOneWay(c, null);
    expect(get()).toMatchObject({ stairsTop: null, oneWayTo: null });
    st().undo();
    expect(get().oneWayTo).toBe(a);
  });
});

describe('corridor width', () => {
  const threeRooms = () => [addRectRoom(0, 0, 50, 50), addRectRoom(100, 0, 50, 50), addRectRoom(200, 0, 50, 50)];
  const width = (id: string) => level().corridors.find((c) => c.id === id)!.width;

  it('a new corridor gets the width the previous one was set to', () => {
    const [a, b, c] = threeRooms();
    const first = addCorridor(a, b)!;
    expect(width(first)).toBe(28);
    setCorridorWidth(first, 12);
    expect(st().doc.settings.corridorWidth).toBe(12);
    expect(width(addCorridor(b, c)!)).toBe(12);
  });

  it('changing an older corridor leaves the next width alone', () => {
    const [a, b, c] = threeRooms();
    const first = addCorridor(a, b)!;
    const second = addCorridor(b, c)!;
    setCorridorWidth(second, 16);
    setCorridorWidth(first, 40);
    expect(width(first)).toBe(40);
    expect(st().doc.settings.corridorWidth).toBe(16);
    expect(width(addCorridor(a, c)!)).toBe(16);
  });

  it('one undo step reverts both the corridor and the next width', () => {
    const [a, b] = threeRooms();
    const c = addCorridor(a, b)!;
    setCorridorWidth(c, 20);
    setCorridorWidth(c, 14); // dragging the slider coalesces
    st().undo();
    expect(width(c)).toBe(28);
    expect(st().doc.settings.corridorWidth).toBe(28);
  });

  it('after a reload, the last corridor on the level counts as the newest', () => {
    const [a, b, c] = threeRooms();
    addCorridor(a, b);
    const last = addCorridor(b, c)!;
    st().replaceDoc(structuredClone(st().doc), false);
    setCorridorWidth(last, 10);
    expect(st().doc.settings.corridorWidth).toBe(10);
  });
});

describe('objects', () => {
  it('nudging a room takes its objects and ink along, in one undo step', () => {
    const room = addRectRoom(0, 0, 100, 100);
    const inside = addStamp('pillar', { x: 50, y: 50 });
    const outside = addStamp('pillar', { x: 300, y: 50 });
    const scribble = addScribble([[10, 10, 0.5], [20, 20, 0.5]], 3, '#000');
    st().select({ kind: 'room', id: room });
    nudgeSelection(10, 0);
    nudgeSelection(10, 0);
    const pos = (id: string) => level().stamps.find((s) => s.id === id)!;
    expect(pos(inside)).toMatchObject({ x: 70, y: 50 });
    expect(pos(outside)).toMatchObject({ x: 300, y: 50 });
    expect(level().scribbles.find((s) => s.id === scribble)!.points[0]).toEqual([30, 10, 0.5]);
    st().undo();
    expect(pos(inside)).toMatchObject({ x: 50, y: 50 });
    expect(level().rooms[0]).toMatchObject({ x: 0, y: 0 });
  });

  it('restacking changes the drawing order and can be undone', () => {
    const a = addStamp('pillar', { x: 0, y: 0 });
    const b = addStamp('statue', { x: 10, y: 0 });
    const order = () => level().stamps.map((s) => s.id);
    restackStamp(a, 'front');
    expect(order()).toEqual([b, a]);
    restackStamp(a, 'front'); // already on top: no extra undo step
    st().undo();
    expect(order()).toEqual([a, b]);
  });
});

describe('locked doors', () => {
  it('can only lock an existing door, and go when the door goes', () => {
    const a = addRectRoom(0, 0, 50, 50);
    const b = addRectRoom(100, 0, 50, 50);
    const c = addCorridor(a, b)!;
    const get = () => level().corridors.find((x) => x.id === c)!;
    expect(get().lockedDoors).toEqual([]);
    setCorridorDoorLocked(c, a, true);
    expect(get().lockedDoors).toEqual([]); // no door there yet
    setCorridorDoor(c, a, true);
    setCorridorDoor(c, b, true);
    setCorridorDoorLocked(c, b, true);
    setCorridorDoorLocked(c, a, true);
    expect(get().lockedDoors).toEqual([a, b]);
    setCorridorDoorLocked(c, a, false);
    expect(get().lockedDoors).toEqual([b]);
    setCorridorDoor(c, b, false);
    expect(get().lockedDoors).toEqual([]);
    st().undo();
    expect(get()).toMatchObject({ doors: [a, b], lockedDoors: [b] });
  });
});

describe('level numbers', () => {
  it('move a level to a position, clamped, typing coalesced into one undo step', () => {
    const a = level().id;
    const b = addLevel();
    const c = addLevel();
    const order = () => st().doc.levels.map((l) => l.id);
    setLevelNumber(a, 3);
    expect(order()).toEqual([b, c, a]);
    setLevelNumber(a, 9);
    expect(order()).toEqual([b, c, a]);
    setLevelNumber(a, 1);
    st().undo();
    expect(order()).toEqual([a, b, c]);
  });
});

describe('corridor door state', () => {
  it('sets no door, a door or a locked door in one undo step', () => {
    const a = addRectRoom(0, 0, 40, 40);
    const b = addRectRoom(100, 0, 40, 40);
    const id = addCorridor(a, b)!;
    const c = () => level().corridors.find((x) => x.id === id)!;
    setCorridorDoorState(id, b, 'locked');
    expect(c().doors).toEqual([b]);
    expect(c().lockedDoors).toEqual([b]);
    setCorridorDoorState(id, b, 'door');
    expect(c().lockedDoors).toEqual([]);
    setCorridorDoorState(id, a, 'locked');
    setCorridorDoorState(id, a, 'none');
    expect(c().doors).toEqual([b]);
    expect(c().lockedDoors).toEqual([]);
    st().undo();
    expect(c().doors).toEqual([a, b]);
    expect(c().lockedDoors).toEqual([a]);
    setCorridorDoorState(id, 'elsewhere', 'door');
    expect(c().doors).toEqual([a, b]);
  });
});

describe('context menu commands', () => {
  it('straighten a corridor, remove one bend, centre both ends', () => {
    const a = addRectRoom(0, 0, 40, 40);
    const b = addRectRoom(200, 0, 40, 40);
    const id = addCorridor(a, b)!;
    const c = () => level().corridors.find((x) => x.id === id)!;
    st().changeLevel((l) => {
      const x = l.corridors.find((k) => k.id === id)!;
      x.waypoints = [{ x: 80, y: 60 }, { x: 120, y: 60 }, { x: 160, y: 60 }];
      x.fromAnchor = { u: 0.9, v: 0.5 };
      x.toAnchor = { u: 0.1, v: 0.5 };
    });
    removeCorridorBend(id, 1);
    expect(c().waypoints).toEqual([{ x: 80, y: 60 }, { x: 160, y: 60 }]);
    straightenCorridor(id);
    expect(c().waypoints).toEqual([]);
    centreCorridorEnds(id);
    expect(c().fromAnchor).toBeNull();
    expect(c().toAnchor).toBeNull();
    st().undo();
    expect(c().fromAnchor).toEqual({ u: 0.9, v: 0.5 });
    expect(c().toAnchor).toEqual({ u: 0.1, v: 0.5 });
  });

  it('delete a polygon corner, keeping at least three', () => {
    const id = addPolyRoom([
      { x: 0, y: 0 },
      { x: 50, y: 0 },
      { x: 50, y: 50 },
      { x: 0, y: 50 },
    ]);
    const pts = () => {
      const r = level().rooms.find((x) => x.id === id)!;
      return r.shape === 'polygon' ? r.points : [];
    };
    deletePolygonPoint(id, 1);
    expect(pts()).toEqual([
      { x: 0, y: 0 },
      { x: 50, y: 50 },
      { x: 0, y: 50 },
    ]);
    deletePolygonPoint(id, 0);
    expect(pts()).toHaveLength(3);
  });
});

describe('adversaries between rooms', () => {
  it('move to another room in one undo step, and copy within their room', () => {
    const a = addRectRoom(0, 0, 40, 40);
    const b = addRectRoom(100, 0, 40, 40);
    const x = addAdversary(a);
    const y = addAdversary(a);
    updateAdversary(a, x, { name: 'Brine Rat' });
    const ids = (r: string) => level().rooms.find((k) => k.id === r)!.adversaries.map((v) => v.id);
    transferAdversary(a, x, b);
    expect(ids(a)).toEqual([y]);
    expect(ids(b)).toEqual([x]);
    st().undo();
    expect(ids(a)).toEqual([x, y]);
    expect(ids(b)).toEqual([]);
    const copy = duplicateAdversary(a, x)!;
    expect(ids(a)).toEqual([x, copy, y]);
    expect(level().rooms.find((k) => k.id === a)!.adversaries[1].name).toBe('Brine Rat');
    transferAdversary(a, x, a);
    expect(ids(a)).toEqual([x, copy, y]);
  });
});
