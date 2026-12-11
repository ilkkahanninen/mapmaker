import { memo, useId, useMemo } from 'react';
import { labelPoint, polygonPath, polylinePath } from '../model/geometry';
import { corridorPoints } from '../model/links';
import type { Level, Room, Scribble, Settings, Stamp } from '../model/types';
import { STAMPS } from '../stamps/library';
import { scribblePath } from './strokes';

const EDGE = 'rgba(70, 48, 28, 0.38)';
export const NUMBER_FONT = "'Courier Prime', 'Courier New', monospace";

const RoomShape = memo(function RoomShape({ room, paper }: { room: Room; paper: string }) {
  const common = { fill: paper, stroke: EDGE, strokeWidth: 0.8, 'data-kind': 'room', 'data-id': room.id };
  return room.shape === 'rect' ? (
    <rect x={room.x} y={room.y} width={room.w} height={room.h} {...common} />
  ) : (
    <path d={polygonPath(room.points)} strokeLinejoin="round" {...common} />
  );
});

const StampShape = memo(function StampShape({ stamp, ink, paper }: { stamp: Stamp; ink: string; paper: string }) {
  const def = STAMPS[stamp.kind];
  return (
    <g
      transform={`translate(${stamp.x} ${stamp.y}) rotate(${stamp.rotation}) scale(${stamp.scale})`}
      data-kind="stamp"
      data-id={stamp.id}
    >
      <rect x={-16} y={-16} width={32} height={32} fill="transparent" />
      {def?.art({ ink, paper })}
    </g>
  );
});

const ScribbleShape = memo(function ScribbleShape({ scribble }: { scribble: Scribble }) {
  const d = useMemo(() => scribblePath(scribble.points, scribble.size), [scribble.points, scribble.size]);
  return <path d={d} fill={scribble.color} data-kind="scribble" data-id={scribble.id} />;
});

/**
 * Renders one level of the map. Shared by the editor canvas and the print view.
 * Elements carry data-kind / data-id so the editor can tell what was clicked.
 */
export function MapLayers({ level, settings, firstNumber }: { level: Level; settings: Settings; firstNumber: number }) {
  const { paperColor, inkColor, numberSize } = settings;
  const corridors = useMemo(
    () =>
      level.corridors.flatMap((c) => {
        const pts = corridorPoints(level, c);
        return pts ? [{ c, d: polylinePath(pts) }] : [];
      }),
    // corridorPoints only reads rooms and corridors
    [level.corridors, level.rooms],
  );
  const bg = level.background;
  // Unique per instance: the print view renders a second copy while the editor's is hidden,
  // and a filter referenced from inside a display:none subtree makes Chrome skip the shapes.
  const filterId = `mm-paper-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;

  return (
    <>
      <defs>
        <filter id={filterId} x="-10%" y="-10%" width="120%" height="120%">
          <feDropShadow dx="1.2" dy="2" stdDeviation="1.6" floodColor="#24140a" floodOpacity="0.45" />
        </filter>
      </defs>

      {bg && (
        <image
          href={bg.dataUrl}
          x={bg.x}
          y={bg.y}
          width={bg.width * bg.scale}
          height={bg.height * bg.scale}
          opacity={bg.opacity}
          preserveAspectRatio="none"
          data-kind="background"
        />
      )}

      <g filter={`url(#${filterId})`}>
        {corridors.map(({ c, d }) => (
          <path
            key={`e${c.id}`}
            d={d}
            fill="none"
            stroke={EDGE}
            strokeWidth={c.width + 1.6}
            strokeLinejoin="round"
          />
        ))}
        {corridors.map(({ c, d }) => (
          <path
            key={c.id}
            d={d}
            fill="none"
            stroke={paperColor}
            strokeWidth={c.width}
            strokeLinejoin="round"
            data-kind="corridor"
            data-id={c.id}
          />
        ))}
        {level.rooms.map((r) => (
          <RoomShape key={r.id} room={r} paper={paperColor} />
        ))}
      </g>

      <g>
        {level.stamps.map((s) => (
          <StampShape key={s.id} stamp={s} ink={inkColor} paper={paperColor} />
        ))}
      </g>

      <g>
        {level.scribbles.map((s) => (
          <ScribbleShape key={s.id} scribble={s} />
        ))}
      </g>

      <g pointerEvents="none" fontFamily={NUMBER_FONT} fontSize={numberSize} fill="#26221f" textAnchor="middle">
        {level.rooms.map((r, i) => {
          const p = labelPoint(r);
          return (
            <text key={r.id} x={p.x} y={p.y} dominantBaseline="central">
              {firstNumber + i}
            </text>
          );
        })}
      </g>
    </>
  );
}
