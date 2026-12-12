import { describe, expect, it } from 'vitest';
import { adversaryInitial, roomMarkers } from './markers';
import type { Room } from './types';

const adv = (id: string, name = '') => ({ id, name, stats: '', description: '', abilities: '' });
const room = (adversaries = [adv('a'), adv('b')]): Room => ({
  id: 'r',
  name: '',
  description: '',
  adversaries,
  shape: 'rect',
  x: 0,
  y: 0,
  w: 200,
  h: 100,
});

describe('room markers', () => {
  it('sit in one row centred below the number: links first, then adversaries', () => {
    const m = roomMarkers(room(), { up: false, down: true }, 20);
    expect(m.map((x) => (x.type === 'link' ? x.dir : x.id))).toEqual(['down', 'a', 'b']);
    // label point of a rectangle is its centre (100, 50)
    for (const x of m) expect(x.y).toBeGreaterThan(50 + 10);
    expect(new Set(m.map((x) => x.y)).size).toBe(1);
    const left = m[0].x - (m[0].type === 'link' ? m[0].w / 2 : 0);
    const last = m[m.length - 1];
    const right = last.x + (last.type === 'adversary' ? last.r : 0);
    expect((left + right) / 2).toBeCloseTo(100);
    // No overlaps.
    for (let i = 1; i < m.length; i++) expect(m[i].x).toBeGreaterThan(m[i - 1].x);
  });

  it('are empty without links or adversaries', () => {
    expect(roomMarkers(room([]), { up: false, down: false }, 20)).toEqual([]);
  });

  it('show an initial per adversary', () => {
    expect(adversaryInitial('brine rat')).toBe('B');
    expect(adversaryInitial('  "Öljy" golem')).toBe('Ö');
    expect(adversaryInitial('')).toBe('?');
  });
});
