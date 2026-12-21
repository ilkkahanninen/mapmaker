import { describe, expect, it } from 'vitest';
import { noticeAnchor, roomNotices } from './notices';
import type { RectRoom } from './types';

const room = (name: string, description: string): RectRoom => ({
  id: 'r',
  shape: 'rect',
  x: 0,
  y: 0,
  w: 50,
  h: 50,
  name,
  description,
  adversaries: [],
});

describe('roomNotices', () => {
  it('lists a missing title and description', () => {
    expect(roomNotices(room('', ''))).toEqual(['missing title', 'missing description']);
  });

  it('treats whitespace as missing', () => {
    expect(roomNotices(room('  ', '\n\n'))).toEqual(['missing title', 'missing description']);
  });

  it('lists only what is missing', () => {
    expect(roomNotices(room('Cellar', ''))).toEqual(['missing description']);
    expect(roomNotices(room('', 'Damp.'))).toEqual(['missing title']);
  });

  it('has no notices for a complete room', () => {
    expect(roomNotices(room('Cellar', 'Damp.'))).toEqual([]);
  });
});

describe('noticeAnchor', () => {
  it('sits left of the number, clear of wider numbers', () => {
    const one = noticeAnchor({ x: 100, y: 50 }, 4, 18);
    const two = noticeAnchor({ x: 100, y: 50 }, 14, 18);
    expect(one.y).toBe(50);
    expect(one.x + one.r).toBeLessThan(100 - 0.3 * 18);
    expect(two.x + two.r).toBeLessThan(100 - 0.6 * 18);
    expect(two.x).toBeLessThan(one.x);
  });
});
