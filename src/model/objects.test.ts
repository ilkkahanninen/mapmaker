import { describe, expect, it } from 'vitest';
import { placeContents, restacked, roomContents, stackNeighbours } from './objects';
import { createLevel, type Level, type Room, type Scribble, type Stamp } from './types';

const rect = (id: string, x: number, y: number, w: number, h: number): Room => ({
  id,
  shape: 'rect',
  x,
  y,
  w,
  h,
  name: '',
  description: '',
  adversaries: [],
});
const stamp = (id: string, x: number, y: number, extra: Partial<Stamp> = {}): Stamp => ({
  id,
  kind: 'pillar',
  x,
  y,
  rotation: 0,
  scale: 1,
  ...extra,
});
const ink = (id: string, pts: [number, number][], size = 3): Scribble => ({
  id,
  points: pts.map(([x, y]) => [x, y, 0.5]),
  size,
  color: '#000',
});
const level = (parts: Partial<Level>): Level => ({ ...createLevel(), ...parts });
const ids = (xs: { id: string }[]) => xs.map((x) => x.id);

describe('roomContents', () => {
  const hall = rect('hall', 0, 0, 200, 100);
  const side = rect('side', 300, 0, 100, 100);

  it('takes objects whose centre is in the room, and doors on its wall', () => {
    const l = level({
      rooms: [hall, side],
      stamps: [stamp('in', 50, 50), stamp('wall', 205, 50), stamp('far', 250, 50), stamp('other', 350, 50)],
    });
    expect(ids(roomContents(l, 'hall').stamps)).toEqual(['in', 'wall']);
    expect(ids(roomContents(l, 'side').stamps)).toEqual(['other']);
  });

  it('leaves things in a room nested inside the room to the inner room', () => {
    const closet = rect('closet', 20, 20, 40, 40);
    const l = level({
      rooms: [hall, closet],
      stamps: [stamp('hall-thing', 150, 50), stamp('closet-thing', 40, 40)],
      scribbles: [ink('closet-ink', [[30, 30], [50, 50]])],
    });
    expect(ids(roomContents(l, 'hall').stamps)).toEqual(['hall-thing']);
    expect(ids(roomContents(l, 'closet').stamps)).toEqual(['closet-thing']);
    expect(ids(roomContents(l, 'hall').scribbles)).toEqual([]);
    expect(ids(roomContents(l, 'closet').scribbles)).toEqual(['closet-ink']);
  });

  it('takes ink only when all of it is in the room', () => {
    const l = level({
      rooms: [hall, side],
      scribbles: [
        ink('inside', [[10, 10], [190, 90]]),
        ink('touching-wall', [[10, 50], [201, 50]]),
        ink('crossing', [[150, 50], [350, 50]]),
        ink('outside', [[250, 200], [260, 210]]),
      ],
    });
    expect(ids(roomContents(l, 'hall').scribbles)).toEqual(['inside', 'touching-wall']);
  });
});

describe('placeContents', () => {
  it('shifts objects and ink from where they started', () => {
    const start = { stamps: [stamp('a', 10, 20)], scribbles: [ink('s', [[0, 0], [5, 5]])] };
    const l = level({ stamps: [stamp('a', 99, 99), stamp('b', 1, 1)], scribbles: [ink('s', [[7, 7]])] });
    placeContents(l, start, 3, -4);
    expect(l.stamps.map((s) => [s.x, s.y])).toEqual([
      [13, 16],
      [1, 1],
    ]);
    expect(l.scribbles[0].points).toEqual([
      [3, -4, 0.5],
      [8, 1, 0.5],
    ]);
  });
});

describe('stacking order', () => {
  // a, b and c overlap one another; far overlaps nothing. Drawing order: a, far, b, c.
  const stamps = [stamp('a', 0, 0), stamp('far', 500, 0), stamp('b', 20, 0), stamp('c', 10, 10)];

  it('counts overlapping objects below and above', () => {
    expect(stackNeighbours(stamps, 'a')).toEqual({ below: 0, above: 2 });
    expect(stackNeighbours(stamps, 'b')).toEqual({ below: 1, above: 1 });
    expect(stackNeighbours(stamps, 'far')).toEqual({ below: 0, above: 0 });
  });

  it('forward steps past the next overlapping object, not one elsewhere', () => {
    expect(ids(restacked(stamps, 'a', 'forward')!)).toEqual(['far', 'b', 'a', 'c']);
    expect(ids(restacked(stamps, 'c', 'backward')!)).toEqual(['a', 'far', 'c', 'b']);
  });

  it('front and back go to the ends', () => {
    expect(ids(restacked(stamps, 'a', 'front')!)).toEqual(['far', 'b', 'c', 'a']);
    expect(ids(restacked(stamps, 'c', 'back')!)).toEqual(['c', 'a', 'far', 'b']);
  });

  it('does nothing when no overlapping object is in the way', () => {
    expect(restacked(stamps, 'c', 'forward')).toBeNull();
    expect(restacked(stamps, 'c', 'front')).toBeNull();
    expect(restacked(stamps, 'a', 'backward')).toBeNull();
    expect(restacked(stamps, 'far', 'front')).toBeNull();
    expect(restacked(stamps, 'missing', 'front')).toBeNull();
  });

  it('takes rotation into account', () => {
    // 45° turns the 32×32 box into a diamond reaching 22.6 along the diagonal.
    const a = stamp('a', 0, 0);
    const turned = [a, stamp('t', 37, 0, { rotation: 45 })];
    const square = [a, stamp('s', 37, 0)];
    expect(stackNeighbours(turned, 'a').above).toBe(1);
    expect(stackNeighbours(square, 'a').above).toBe(0);
  });
});
