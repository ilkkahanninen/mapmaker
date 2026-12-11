import { describe, expect, it } from 'vitest';
import { direction8, labelPoint, levelBounds, pointInPolygon, resizeRect, roomOutline } from './geometry';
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
