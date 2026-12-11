import { beforeEach, describe, expect, it } from 'vitest';
import { roomNumber } from '../model/links';
import { createEmptyDoc } from '../model/types';
import { addCorridor, addRectRoom, deleteSelection, moveRoomOrder, updateRoom } from './actions';
import { useStore } from './store';

const st = () => useStore.getState();

beforeEach(() => {
  useStore.setState({ doc: createEmptyDoc(), past: [], future: [], selection: null, lastKey: null });
});

describe('store', () => {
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

  it('reorders rooms', () => {
    const a = addRectRoom(0, 0, 50, 50);
    const b = addRectRoom(100, 0, 50, 50);
    moveRoomOrder(b, -1);
    expect(roomNumber(st().doc, b)).toBe(1);
    expect(roomNumber(st().doc, a)).toBe(2);
  });

  it('removes corridors with their room and restores both on undo', () => {
    const a = addRectRoom(0, 0, 50, 50);
    const b = addRectRoom(100, 0, 50, 50);
    expect(addCorridor(a, b)).not.toBeNull();
    expect(addCorridor(b, a)).toBeNull(); // duplicate
    expect(addCorridor(a, a)).toBeNull(); // self-link
    st().select({ kind: 'room', id: a });
    deleteSelection();
    expect(st().doc.corridors).toHaveLength(0);
    st().undo();
    expect(st().doc.rooms).toHaveLength(2);
    expect(st().doc.corridors).toHaveLength(1);
    st().redo();
    expect(st().doc.corridors).toHaveLength(0);
  });

  it('coalesces typing into one undo step', () => {
    const a = addRectRoom(0, 0, 50, 50);
    const before = st().past.length;
    for (const name of ['T', 'Th', 'The', 'The Pit']) updateRoom(a, { name }, `name:${a}`);
    expect(st().past.length).toBe(before + 1);
    st().undo();
    expect(st().doc.rooms[0].name).toBe('');
  });

  it('records a drag as one step: checkpoint, then changes without history', () => {
    const a = addRectRoom(0, 0, 50, 50);
    const before = st().past.length;
    st().checkpoint();
    for (let i = 1; i <= 5; i++) {
      st().change(
        (d) => {
          const r = d.rooms[0];
          if (r.shape === 'rect') r.x = i * 10;
        },
        { history: false },
      );
    }
    expect(st().past.length).toBe(before + 1);
    st().undo();
    const r = st().doc.rooms.find((x) => x.id === a);
    expect(r?.shape === 'rect' && r.x).toBe(0);
  });

  it('clears a selection that no longer exists after undo', () => {
    const a = addRectRoom(0, 0, 50, 50);
    expect(st().selection).toEqual({ kind: 'room', id: a });
    st().undo();
    expect(st().selection).toBeNull();
  });
});
