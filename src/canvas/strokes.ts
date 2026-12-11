import { getStroke } from 'perfect-freehand';
import type { StrokePoint } from '../model/types';

function pathFromOutline(points: number[][]): string {
  const len = points.length;
  if (len < 4) return '';
  const avg = (a: number, b: number) => ((a + b) / 2).toFixed(2);
  let a = points[0];
  let b = points[1];
  const c = points[2];
  let d = `M${a[0].toFixed(2)},${a[1].toFixed(2)} Q${b[0].toFixed(2)},${b[1].toFixed(2)} ${avg(b[0], c[0])},${avg(b[1], c[1])} T`;
  for (let i = 2; i < len - 1; i++) {
    a = points[i];
    b = points[i + 1];
    d += `${avg(a[0], b[0])},${avg(a[1], b[1])} `;
  }
  return `${d}Z`;
}

/** Ink-like outline of a freehand stroke as an SVG path. */
export function scribblePath(points: StrokePoint[], size: number, complete = true): string {
  // Mice report a constant 0.5 pressure; only real pens vary it.
  const realPressure = points.some((p) => p[2] !== 0.5 && p[2] !== 0);
  const outline = getStroke(points, {
    size,
    thinning: 0.6,
    smoothing: 0.5,
    streamline: 0.45,
    simulatePressure: !realPressure,
    last: complete,
  });
  return pathFromOutline(outline);
}
