import { bboxOf, polygonPath, polylinePath, STAMP_RADIUS } from '../model/geometry';
import { corridorPoints } from '../model/links';
import type { Level, Pt } from '../model/types';
import type { Selection } from '../store/store';

const SEL = '#1f6feb';

const RESIZE_DIRS: { dir: string; fx: number; fy: number; cursor: string }[] = [
  { dir: 'nw', fx: 0, fy: 0, cursor: 'nwse-resize' },
  { dir: 'n', fx: 0.5, fy: 0, cursor: 'ns-resize' },
  { dir: 'ne', fx: 1, fy: 0, cursor: 'nesw-resize' },
  { dir: 'e', fx: 1, fy: 0.5, cursor: 'ew-resize' },
  { dir: 'se', fx: 1, fy: 1, cursor: 'nwse-resize' },
  { dir: 's', fx: 0.5, fy: 1, cursor: 'ns-resize' },
  { dir: 'sw', fx: 0, fy: 1, cursor: 'nesw-resize' },
  { dir: 'w', fx: 0, fy: 0.5, cursor: 'ew-resize' },
];

function midpoints(pts: Pt[], closed: boolean): Pt[] {
  const out: Pt[] = [];
  const n = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    out.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  }
  return out;
}

/** Selection outline and drag handles. Handles carry data-handle (+ data-index / data-dir). */
export function SelectionOverlay({
  level,
  selection,
  zoom,
  interactive,
}: {
  level: Level;
  selection: Selection;
  zoom: number;
  interactive: boolean;
}) {
  if (!selection) return null;
  const hs = 4.5 / zoom;
  const sw = 1.5 / zoom;
  const dash = `${5 / zoom} ${3.5 / zoom}`;
  const outline = { fill: 'none', stroke: SEL, strokeWidth: sw, strokeDasharray: dash, pointerEvents: 'none' as const };
  const square = (p: Pt, props: Record<string, unknown>, key: string | number) => (
    <rect
      key={key}
      x={p.x - hs}
      y={p.y - hs}
      width={hs * 2}
      height={hs * 2}
      fill="#fff"
      stroke={SEL}
      strokeWidth={sw}
      {...props}
    />
  );
  const diamond = (p: Pt, props: Record<string, unknown>, key: string | number) => (
    <rect
      key={key}
      x={p.x - hs}
      y={p.y - hs}
      width={hs * 2}
      height={hs * 2}
      transform={`rotate(45 ${p.x} ${p.y})`}
      fill={SEL}
      stroke="#fff"
      strokeWidth={sw}
      {...props}
    />
  );
  const dot = (p: Pt, props: Record<string, unknown>, key: string | number) => (
    <circle key={key} cx={p.x} cy={p.y} r={hs * 0.75} fill={SEL} fillOpacity={0.35} stroke={SEL} strokeWidth={sw * 0.7} {...props} />
  );

  if (selection.kind === 'room') {
    const r = level.rooms.find((x) => x.id === selection.id);
    if (!r) return null;
    if (r.shape === 'rect') {
      return (
        <g>
          <rect x={r.x} y={r.y} width={r.w} height={r.h} {...outline} />
          {interactive &&
            RESIZE_DIRS.map(({ dir, fx, fy, cursor }) =>
              square({ x: r.x + r.w * fx, y: r.y + r.h * fy }, { 'data-handle': 'resize', 'data-dir': dir, style: { cursor } }, dir),
            )}
        </g>
      );
    }
    return (
      <g>
        <path d={polygonPath(r.points)} {...outline} />
        {interactive && (
          <>
            {midpoints(r.points, true).map((p, i) =>
              dot(p, { 'data-handle': 'mid', 'data-index': i, style: { cursor: 'copy' } }, `m${i}`),
            )}
            {r.points.map((p, i) => square(p, { 'data-handle': 'vertex', 'data-index': i, style: { cursor: 'move' } }, i))}
          </>
        )}
      </g>
    );
  }

  if (selection.kind === 'corridor') {
    const c = level.corridors.find((x) => x.id === selection.id);
    const pts = c && corridorPoints(level, c);
    if (!c || !pts) return null;
    return (
      <g>
        <path d={polylinePath(pts)} {...outline} strokeLinejoin="round" />
        {interactive && (
          <>
            {midpoints(pts, false).map((p, i) =>
              dot(p, { 'data-handle': 'wmid', 'data-index': i, style: { cursor: 'copy' } }, `m${i}`),
            )}
            {c.waypoints.map((p, i) =>
              square(p, { 'data-handle': 'waypoint', 'data-index': i, style: { cursor: 'move' } }, i),
            )}
            {/* The corridor's ends inside its rooms (index 0: from, 1: to). */}
            {[pts[0], pts[pts.length - 1]].map((p, i) =>
              diamond(p, { 'data-handle': 'end', 'data-index': i, style: { cursor: 'move' } }, `end${i}`),
            )}
          </>
        )}
      </g>
    );
  }

  if (selection.kind === 'stamp') {
    const s = level.stamps.find((x) => x.id === selection.id);
    if (!s) return null;
    const r = STAMP_RADIUS * s.scale * 1.15;
    const a = ((s.rotation - 90) * Math.PI) / 180;
    const rot = { x: s.x + Math.cos(a) * (r + 14 / zoom), y: s.y + Math.sin(a) * (r + 14 / zoom) };
    const scl = { x: s.x + r * Math.SQRT1_2, y: s.y + r * Math.SQRT1_2 };
    return (
      <g>
        <circle cx={s.x} cy={s.y} r={r} {...outline} />
        {interactive && (
          <>
            <line x1={s.x + Math.cos(a) * r} y1={s.y + Math.sin(a) * r} x2={rot.x} y2={rot.y} stroke={SEL} strokeWidth={sw} pointerEvents="none" />
            <circle cx={rot.x} cy={rot.y} r={hs} fill="#fff" stroke={SEL} strokeWidth={sw} data-handle="rotate" style={{ cursor: 'grab' }} />
            {square(scl, { 'data-handle': 'scale', style: { cursor: 'nwse-resize' } }, 'scale')}
          </>
        )}
      </g>
    );
  }

  const s = level.scribbles.find((x) => x.id === selection.id);
  if (!s || !s.points.length) return null;
  const b = bboxOf(s.points.map(([x, y]) => ({ x, y })));
  const pad = s.size;
  return <rect x={b.minX - pad} y={b.minY - pad} width={b.maxX - b.minX + pad * 2} height={b.maxY - b.minY + pad * 2} {...outline} />;
}
