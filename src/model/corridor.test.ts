import { describe, expect, it } from 'vitest';
import {
  corridorDoors,
  corridorFeatures,
  corridorGeometry,
  doorPlacement,
  doorsTouch,
  oneWayArrow,
  polylineLength,
  slicePolyline,
  stairSteps,
} from './corridor';
import { createLevel, type Corridor, type Level, type Pt, type RectRoom } from './types';

const room = (id: string, x: number, y: number, w = 100, h = 100): RectRoom => ({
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
const corridor = (patch: Partial<Corridor> = {}): Corridor => ({
  id: 'c',
  from: 'a',
  to: 'b',
  width: 20,
  fromAnchor: null,
  toAnchor: null,
  waypoints: [],
  label: '',
  doors: [],
  lockedDoors: [],
  stairsTop: null,
  oneWayTo: null,
  ...patch,
});
function level(...rooms: RectRoom[]): Level {
  const l = createLevel();
  l.rooms = rooms;
  return l;
}
const near = (v: number, want: number) => expect(v).toBeCloseTo(want, 6);
const len = ([a, b]: [Pt, Pt]) => Math.hypot(b.x - a.x, b.y - a.y);

describe('corridorGeometry', () => {
  it('finds where a straight corridor crosses each wall', () => {
    const g = corridorGeometry(level(room('a', 0, 0), room('b', 200, 0)), corridor())!;
    expect(g.joins.from).toMatchObject({ pt: { x: 100, y: 50 }, s: 50 });
    expect(g.joins.to).toMatchObject({ pt: { x: 200, y: 50 }, s: 150 });
    expect(Math.abs(g.joins.from!.wall.y)).toBe(1); // a vertical wall
    expect(g.joins.from!.out).toEqual({ x: 1, y: 0 });
    expect(g.joins.to!.out).toEqual({ x: -1, y: 0 });
    expect(g.visible).toEqual([
      { x: 100, y: 50 },
      { x: 200, y: 50 },
    ]);
  });

  it('follows bends', () => {
    // a's centre (50,50) → right to (300,50) → down into b's centre (300,350).
    const g = corridorGeometry(level(room('a', 0, 0), room('b', 250, 300)), corridor({ waypoints: [{ x: 300, y: 50 }] }))!;
    expect(g.joins.from!.pt).toEqual({ x: 100, y: 50 });
    expect(g.joins.to!.pt).toEqual({ x: 300, y: 300 });
    expect(g.joins.to!.wall.y).toBe(0); // b's top wall
    expect(g.visible).toEqual([
      { x: 100, y: 50 },
      { x: 300, y: 50 },
      { x: 300, y: 300 },
    ]);
  });

  it('has nothing visible when the rooms overlap', () => {
    expect(corridorGeometry(level(room('a', 0, 0), room('b', 60, 0)), corridor())!.visible).toEqual([]);
  });

  it('is null when a room is missing', () => {
    expect(corridorGeometry(level(room('a', 0, 0)), corridor())).toBeNull();
  });
});

describe('slicePolyline', () => {
  it('cuts across bends', () => {
    const pts = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
    ];
    expect(polylineLength(pts)).toBe(20);
    expect(slicePolyline(pts, 5, 15)).toEqual([
      { x: 5, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 5 },
    ]);
    expect(slicePolyline(pts, 12, 12)).toEqual([]);
  });
});

describe('doorPlacement', () => {
  it('runs along the wall and covers the corridor', () => {
    const g = corridorGeometry(level(room('a', 0, 0), room('b', 200, 0)), corridor({ width: 28 }))!;
    const door = doorPlacement(g.joins.from!, 28);
    expect({ x: door.x, y: door.y }).toEqual({ x: 100, y: 50 });
    expect(Math.abs(door.angle)).toBe(90);
    expect(door.length).toBe(34);
    near(door.thickness, 10.08);
  });

  it('grows to cover the wider gap of a slanted corridor, within limits', () => {
    // b is down and to the right: the corridor leaves a's right wall at 45°.
    const g = corridorGeometry(level(room('a', 0, 0), room('b', 200, 200)), corridor({ width: 20 }))!;
    near(doorPlacement(g.joins.from!, 20).length, 20 * Math.SQRT2 + 6);
    const grazing = doorPlacement({ pt: { x: 0, y: 0 }, s: 0, wall: { x: 1, y: 0 }, out: { x: 0.999, y: 0.04 } }, 20);
    expect(grazing.length).toBe(20 / 0.4 + 6);
  });
});

describe('corridorDoors', () => {
  const both = corridor({ doors: ['a', 'b'] });
  const doorsBetween = (gap: number) => corridorDoors(both, corridorGeometry(level(room('a', 0, 0), room('b', 100 + gap, 0)), both)!);

  it('draws a door at each end when there is room', () => {
    expect(doorsBetween(20).map((d) => d.x)).toEqual([100, 120]);
  });

  it('joins the two into one door in the middle when less than a door thickness would be left between them', () => {
    // Doors on a 20-wide corridor are 7.2 thick, so they join when the walls are under 14.4 apart.
    expect(doorsBetween(15)).toHaveLength(2);
    const [joined, ...rest] = doorsBetween(14);
    expect(rest).toEqual([]);
    expect(joined).toMatchObject({ x: 107, y: 50, length: 26 });
    expect(Math.abs(joined.angle)).toBe(90);
    expect(doorsBetween(0)).toHaveLength(1);
  });

  it('joins the doors of the 21-wide corridor with walls 11.5 apart', () => {
    const c = corridor({ width: 21, doors: ['a', 'b'] });
    const g = corridorGeometry(level(room('a', 0, 0, 134, 119.5), room('b', -1.3, 131, 134.7, 72.5)), c)!;
    expect(polylineLength(g.visible)).toBeCloseTo(11.5, 0);
    expect(corridorDoors(c, g)).toHaveLength(1);
  });

  it('draws only the doors that are ticked', () => {
    const g = corridorGeometry(level(room('a', 0, 0), room('b', 105, 0)), corridor({ doors: ['b'] }))!;
    expect(corridorDoors(corridor({ doors: ['b'] }), g).map((d) => d.x)).toEqual([105]);
  });
});

describe('doorsTouch', () => {
  const door = (x: number, y: number, angle: number) => ({ x, y, angle, length: 30, thickness: 8 });
  it('tests the rotated rectangles, not just their centres', () => {
    expect(doorsTouch(door(0, 0, 90), door(12, 0, 90))).toBe(false); // side by side, 4 apart
    expect(doorsTouch(door(0, 0, 90), door(9, 0, 90))).toBe(true); // 1 apart: within the margin
    expect(doorsTouch(door(0, 0, 0), door(20, 0, 90))).toBe(true); // a T: 15 + 4 reaches 20 within the margin
    expect(doorsTouch(door(0, 0, 0), door(22, 0, 90))).toBe(false);
  });
});

describe('stairSteps', () => {
  const straight = [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
  ];

  it('are full width at the top and narrow towards the bottom', () => {
    const up = stairSteps(straight, 20, true);
    expect(up.length).toBe(25); // every 4 units, starting 2 in
    for (const [a, b] of up) expect(a.x).toBeCloseTo(b.x, 9); // across the corridor
    expect(len(up[0])).toBeLessThan(len(up[up.length - 1]));
    near(len(up[up.length - 1]), 2 * 20 * 0.46 * (0.5 + 0.5 * (98 / 100)));
    const down = stairSteps(straight, 20, false);
    expect(len(down[0])).toBeGreaterThan(len(down[down.length - 1]));
  });

  it('keep clear of bends', () => {
    const steps = stairSteps([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }], 20, true);
    const atCorner = steps.filter(([a, b]) => Math.hypot((a.x + b.x) / 2 - 100, (a.y + b.y) / 2) < 10);
    expect(atCorner).toEqual([]);
  });

  it('are empty without a visible corridor', () => {
    expect(stairSteps([], 20, true)).toEqual([]);
  });
});

describe('oneWayArrow', () => {
  it('sits in the middle and points the way the corridor can be walked', () => {
    const bent = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
    ];
    expect(oneWayArrow(bent, true)).toEqual({ x: 100, y: 0, angle: 0 });
    expect(oneWayArrow([{ x: 0, y: 0 }, { x: 0, y: 40 }], false)).toEqual({ x: 0, y: 20, angle: -90 });
    expect(oneWayArrow([], true)).toBeNull();
  });
});

describe('corridor ends away from the centre', () => {
  // A long hall with a room below its east end.
  const hall = room('a', 0, 0, 400, 40);
  const below = room('b', 360, 200, 40, 40);

  it('leave the hall where the end is placed, and follow when it is resized', () => {
    const c = corridor({ fromAnchor: { u: 0.95, v: 0.5 } });
    const g = corridorGeometry(level(hall, below), c)!;
    expect(g.joins.from!.pt).toEqual({ x: 380, y: 40 }); // straight down out of the bottom wall
    const wider = corridorGeometry(level({ ...hall, w: 800 }, below), c)!;
    near(wider.pts[0].x, 760);
  });

  it('put doors at the new place', () => {
    const c = corridor({ fromAnchor: { u: 0.95, v: 0.5 }, doors: ['a'] });
    const [door] = corridorDoors(c, corridorGeometry(level(hall, below), c)!);
    expect(door).toMatchObject({ x: 380, y: 40 });
  });
});

describe('locked doors', () => {
  const doorsBetween = (gap: number, lockedDoors: string[]) => {
    const c = corridor({ doors: ['a', 'b'], lockedDoors });
    return corridorDoors(c, corridorGeometry(level(room('a', 0, 0), room('b', 100 + gap, 0)), c)!);
  };

  it('are marked on the door at their own end', () => {
    expect(doorsBetween(40, ['b']).map((d) => d.locked)).toEqual([false, true]);
  });

  it('lock the joined door when either end is locked', () => {
    expect(doorsBetween(10, ['a'])).toMatchObject([{ locked: true }]);
    expect(doorsBetween(10, [])).toMatchObject([{ locked: false }]);
  });

  it('are described from each room, near and far', () => {
    const c = corridor({ doors: ['a', 'b'], lockedDoors: ['a'] });
    expect(corridorFeatures(c, 'b')).toEqual(['doors with the near one locked']); // seen from a
    expect(corridorFeatures(c, 'a')).toEqual(['doors with the far one locked']); // seen from b
    expect(corridorFeatures({ ...c, lockedDoors: ['a', 'b'] }, 'b')).toEqual(['locked doors']);
    expect(corridorFeatures(c, 'b', 1)).toEqual(['locked door']); // joined into one
    expect(corridorFeatures(corridor({ doors: ['b'], lockedDoors: ['b'] }), 'a')).toEqual(['locked door']);
  });
});
