import { memo, useId, useMemo } from 'react';
import { clamp, labelPoint, polygonPath, polylinePath } from '../model/geometry';
import { corridorDoors, corridorGeometry, oneWayArrow, stairSteps, type DoorPlacement } from '../model/corridor';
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

/** A plank door, like the Door stamp, stretched to cover the corridor's gap in the wall. */
function CorridorDoor({ door, ink, paper }: { door: DoorPlacement; ink: string; paper: string }) {
  const l = door.length / 2;
  const t = door.thickness / 2;
  const outline = `M${-l} ${-t} L${l + 0.2} ${-t + 0.2} L${l} ${t} L${-l - 0.1} ${t - 0.2} Z`;
  if (door.locked) {
    // Like the Locked door object: solid ink with a paper keyhole.
    const k = t / 5;
    return (
      <g transform={`translate(${door.x} ${door.y}) rotate(${door.angle})`} strokeLinejoin="round" data-feature="door" data-locked="true">
        <path d={outline} fill={ink} stroke={ink} strokeWidth={1.8} />
        {/* The keyhole stays upright on the page, whichever way the wall runs. */}
        <g transform={`rotate(${-door.angle})`}>
          <circle cx={0} cy={-1 * k} r={1.7 * k} fill={paper} />
          <path d={`M${-0.9 * k} ${-0.5 * k} L${-1.3 * k} ${2.8 * k} H${1.3 * k} L${0.9 * k} ${-0.5 * k} Z`} fill={paper} />
        </g>
      </g>
    );
  }
  const planks = Math.max(1, Math.round(door.length / 4.4) - 1);
  let d = '';
  for (let k = 1; k <= planks; k++) {
    const x = -l + (k * door.length) / (planks + 1);
    d += `M${x.toFixed(2)} ${(-t + 0.3).toFixed(2)} V${(t - 0.3).toFixed(2)} `;
  }
  return (
    <g transform={`translate(${door.x} ${door.y}) rotate(${door.angle})`} stroke={ink} strokeLinejoin="round" data-feature="door">
      <path d={outline} fill={paper} strokeWidth={1.8} />
      <path d={d} strokeWidth={0.9} strokeLinecap="round" fill="none" />
    </g>
  );
}

const ScribbleShape = memo(function ScribbleShape({ scribble }: { scribble: Scribble }) {
  const d = useMemo(() => scribblePath(scribble.points, scribble.size), [scribble.points, scribble.size]);
  return <path d={d} fill={scribble.color} data-kind="scribble" data-id={scribble.id} />;
});

/** One-way arrow with a paper halo, so it reads on top of stairs too. */
function OneWayArrow({
  arrow,
  width,
  ink,
  paper,
}: {
  arrow: { x: number; y: number; angle: number };
  width: number;
  ink: string;
  paper: string;
}) {
  const k = clamp(width * 0.4, 5, 14);
  const d = `M${-k} 0 H${k} M${k * 0.3} ${-k * 0.6} L${k} 0 L${k * 0.3} ${k * 0.6}`;
  return (
    <g transform={`translate(${arrow.x} ${arrow.y}) rotate(${arrow.angle})`} strokeLinejoin="round" data-feature="one-way">
      <path d={d} stroke={paper} strokeWidth={5} />
      <path d={d} stroke={ink} strokeWidth={1.8} />
    </g>
  );
}

/**
 * Renders one level of the map. Shared by the editor canvas and the print view.
 * Elements carry data-kind / data-id so the editor can tell what was clicked.
 */
export function MapLayers({ level, settings, firstNumber }: { level: Level; settings: Settings; firstNumber: number }) {
  const { paperColor, inkColor, numberSize } = settings;
  const corridors = useMemo(
    () =>
      level.corridors.flatMap((c) => {
        const g = corridorGeometry(level, c);
        if (!g) return [];
        const doors = corridorDoors(c, g);
        const steps = c.stairsTop ? stairSteps(g.visible, c.width, c.stairsTop === c.to) : [];
        const arrow = c.oneWayTo ? oneWayArrow(g.visible, c.oneWayTo === c.to) : null;
        return [{ c, d: polylinePath(g.pts), doors, steps, arrow }];
      }),
    // corridorGeometry only reads rooms and corridors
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
        {corridors.map(({ c, steps, arrow }) =>
          steps.length || arrow ? (
            <g key={`f${c.id}`} data-kind="corridor" data-id={c.id} stroke={inkColor} fill="none" strokeLinecap="round">
              {steps.length > 0 && (
                <path
                  d={steps.map(([a, b]) => `M${a.x.toFixed(2)} ${a.y.toFixed(2)} L${b.x.toFixed(2)} ${b.y.toFixed(2)}`).join(' ')}
                  strokeWidth={1.1}
                  data-feature="stairs"
                />
              )}
              {arrow && <OneWayArrow arrow={arrow} width={c.width} ink={inkColor} paper={paperColor} />}
            </g>
          ) : null,
        )}
        {level.rooms.map((r) => (
          <RoomShape key={r.id} room={r} paper={paperColor} />
        ))}
      </g>

      <g>
        {corridors.map(({ c, doors }) =>
          doors.length ? (
            <g key={`d${c.id}`} data-kind="corridor" data-id={c.id}>
              {doors.map((door, i) => (
                <CorridorDoor key={i} door={door} ink={inkColor} paper={paperColor} />
              ))}
            </g>
          ) : null,
        )}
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
