import { describe, expect, it } from 'vitest';
import { anchorAt, corridorEnd, direction8, keepInside, labelPoint, levelBounds, pointInPolygon, resizeRect, roomOutline } from './geometry';
import { createLevel, type PolyRoom, type RectRoom } from './types';

const rect: RectRoom = { id: 'a', shape: 'rect', x: 10, y: 20, w: 100, h: 50, name: '', description: '', adversaries: [] };
// An L shape whose centroid lies outside the polygon.
const ell: PolyRoom = {
  id: 'b',
  shape: 'polygon',
  name: '',
  description: '',
  adversaries: [],
  points: [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { x: 100, y: 20 },
    { x: 20, y: 20 },
    { x: 20, y: 100 },
    { x: 0, y: 100 },
  ],
};

describe('geometry', () => {
  it('outlines a rect room clockwise', () => {
    expect(roomOutline(rect)).toEqual([
      { x: 10, y: 20 },
      { x: 110, y: 20 },
      { x: 110, y: 70 },
      { x: 10, y: 70 },
    ]);
  });

  it('puts the label at the centre of a rect', () => {
    expect(labelPoint(rect)).toEqual({ x: 60, y: 45 });
  });

  it('puts the label inside a concave polygon', () => {
    expect(pointInPolygon(labelPoint(ell), ell.points)).toBe(true);
  });

  it('tests points against polygons', () => {
    expect(pointInPolygon({ x: 10, y: 50 }, ell.points)).toBe(true);
    expect(pointInPolygon({ x: 50, y: 50 }, ell.points)).toBe(false);
  });

  it('gives 8-way arrows in screen coordinates', () => {
    const o = { x: 0, y: 0 };
    expect(direction8(o, { x: 10, y: 0 })).toBe('→');
    expect(direction8(o, { x: 10, y: 10 })).toBe('↘');
    expect(direction8(o, { x: 0, y: 10 })).toBe('↓');
    expect(direction8(o, { x: -10, y: 10 })).toBe('↙');
    expect(direction8(o, { x: -10, y: 0 })).toBe('←');
    expect(direction8(o, { x: -10, y: -10 })).toBe('↖');
    expect(direction8(o, { x: 0, y: -10 })).toBe('↑');
    expect(direction8(o, { x: 10, y: -10 })).toBe('↗');
    expect(direction8(o, { x: 10, y: 3 })).toBe('→');
  });

  it('resizes a rect from any handle and normalises flips', () => {
    expect(resizeRect(rect, 'se', { x: 210, y: 120 })).toMatchObject({ x: 10, y: 20, w: 200, h: 100 });
    expect(resizeRect(rect, 'w', { x: 200, y: 0 })).toMatchObject({ x: 110, w: 90, y: 20, h: 50 });
  });

  it('bounds all content on a level, including its background', () => {
    const level = createLevel();
    expect(levelBounds(level)).toBeNull();
    level.rooms.push(rect);
    level.stamps.push({ id: 's', kind: 'door', x: 300, y: 300, rotation: 0, scale: 1 });
    expect(levelBounds(level)).toEqual({ minX: 10, minY: 20, maxX: 316, maxY: 316 });
    level.background = { dataUrl: '', width: 1000, height: 500, x: -100, y: -50, scale: 0.5, opacity: 1, locked: false };
    expect(levelBounds(level)).toEqual({ minX: -100, minY: -50, maxX: 400, maxY: 316 });
  });
});

describe('corridor ends', () => {
  it('sit at the room centre without an anchor', () => {
    expect(corridorEnd(rect, null)).toEqual(labelPoint(rect));
  });

  it('keep their relative place when a room is resized', () => {
    const a = anchorAt(rect, { x: 100, y: 45 })!; // 90% across, halfway down
    expect(a.u).toBeCloseTo(0.9);
    expect(a.v).toBeCloseTo(0.5);
    expect(corridorEnd({ ...rect, w: 200 }, a)).toEqual({ x: 190, y: 45 });
  });

  it('stay just inside a rectangle room', () => {
    expect(keepInside(rect, { x: 500, y: -40 })).toEqual({ x: 109, y: 21 });
    expect(corridorEnd(rect, anchorAt(rect, { x: -100, y: 45 }))).toEqual({ x: 11, y: 45 });
  });

  it('move a point outside a polygon room just inside its nearest wall', () => {
    const notch = { x: 50, y: 50 }; // in the L's missing corner
    const p = keepInside(ell, notch);
    expect(pointInPolygon(p, ell.points)).toBe(true);
    expect(Math.hypot(p.x - notch.x, p.y - notch.y)).toBeCloseTo(31, 5);
    expect(keepInside(ell, { x: 10, y: 50 })).toEqual({ x: 10, y: 50 }); // already inside
  });

  it('stay half the corridor width from the walls', () => {
    expect(corridorEnd(rect, anchorAt(rect, { x: 500, y: 45 }, 14), 14)).toEqual({ x: 96, y: 45 });
    // Widening the corridor later pulls the end in further.
    expect(corridorEnd(rect, anchorAt(rect, { x: 500, y: 45 }, 14), 20)).toEqual({ x: 90, y: 45 });
    // In the L's 20-wide arms a 28-wide corridor can't keep 14 away: it settles 1 in.
    const p = keepInside(ell, { x: 150, y: 10 }, 14);
    expect(pointInPolygon(p, ell.points)).toBe(true);
    expect(p.x).toBeCloseTo(99);
  });

  it('stay inside a polygon room after it is reshaped', () => {
    const a = anchorAt(ell, { x: 90, y: 10 })!; // in the L's top arm
    const shorter = { ...ell, points: ell.points.map((q) => (q.x === 100 ? { ...q, x: 60 } : q)) };
    const end = corridorEnd({ ...shorter, points: [...shorter.points] }, a);
    expect(pointInPolygon(end, shorter.points)).toBe(true);
    // The arm got shorter but the bounding box did too, so the end moved along with it.
    expect(end.x).toBeCloseTo(54);
  });
});
