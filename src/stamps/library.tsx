import type { ReactElement } from 'react';
import type { StampKind } from '../model/types';

export interface ArtProps {
  ink: string;
  paper: string;
}

interface StampDef {
  label: string;
  art: (p: ArtProps) => ReactElement;
}

const line = { strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' } as const;

/**
 * Each symbol is drawn in a 32×32 box centred on the origin, in a loose pen-and-ink style.
 * Doors and walls are drawn horizontally: rotate the stamp for vertical walls.
 */
export const STAMPS: Record<StampKind, StampDef> = {
  door: {
    label: 'Door',
    art: ({ ink, paper }) => (
      <g stroke={ink} strokeWidth={1.8} strokeLinejoin="round">
        <path d="M-11 -5 L11.2 -4.8 L11 5 L-11.1 4.8 Z" fill={paper} />
        <path d="M-6.6 -4.7 V4.7 M-2.2 -4.8 V4.8 M2.2 -4.8 V4.8 M6.6 -4.7 V4.7" strokeWidth={0.9} {...line} />
      </g>
    ),
  },
  'double-door': {
    label: 'Double door',
    art: ({ ink, paper }) => (
      <g stroke={ink} strokeWidth={1.8} strokeLinejoin="round">
        <path d="M-13 -4.6 L13 -4.4 L12.8 4.6 L-12.9 4.4 Z" fill={paper} />
        <path d="M0 -4.5 V4.5" strokeWidth={1.6} {...line} />
        <path d="M-9 -4.3 V4.3 M-4.5 -4.4 V4.4 M4.5 -4.4 V4.4 M9 -4.3 V4.3" strokeWidth={0.8} {...line} />
      </g>
    ),
  },
  'secret-door': {
    label: 'Secret door',
    art: ({ ink, paper }) => (
      <g>
        <path d="M-13 0 H13" stroke={ink} strokeWidth={1} strokeDasharray="2 2.5" {...line} />
        <path
          d="M5 -7.5 C2 -10.5 -5.5 -9.5 -5 -4.5 C-4.6 -0.8 5.2 -1.6 5.3 3.6 C5.4 9 -2.6 10.4 -6 6.8"
          stroke={paper}
          strokeWidth={5}
          {...line}
        />
        <path
          d="M5 -7.5 C2 -10.5 -5.5 -9.5 -5 -4.5 C-4.6 -0.8 5.2 -1.6 5.3 3.6 C5.4 9 -2.6 10.4 -6 6.8"
          stroke={ink}
          strokeWidth={2.2}
          {...line}
        />
      </g>
    ),
  },
  'locked-door': {
    label: 'Locked door',
    art: ({ ink, paper }) => (
      <g strokeLinejoin="round">
        <path d="M-11 -5 L11.2 -4.8 L11 5 L-11.1 4.8 Z" fill={ink} stroke={ink} strokeWidth={1.8} />
        <circle cx={0} cy={-1} r={1.7} fill={paper} />
        <path d="M-0.9 -0.5 L-1.3 2.8 H1.3 L0.9 -0.5 Z" fill={paper} />
      </g>
    ),
  },
  portcullis: {
    label: 'Portcullis',
    art: ({ ink, paper }) => (
      <g stroke={ink} strokeLinejoin="round">
        <rect x={-12} y={-4.5} width={24} height={9} fill={paper} strokeWidth={1.4} />
        <path d="M-8 -6 V6 M-4 -6 V6 M0 -6 V6 M4 -6 V6 M8 -6 V6" strokeWidth={1.6} {...line} />
        <path d="M-12 0 H12" strokeWidth={1} {...line} />
      </g>
    ),
  },
  stairs: {
    label: 'Stairs',
    art: ({ ink, paper }) => (
      <g stroke={ink} strokeLinejoin="round">
        <path d="M-8 -15 L8.2 -14.8 L8 15 L-8.1 14.8 Z" fill={paper} strokeWidth={1.6} />
        <path
          d="M-8 -11 H8 M-8 -7 H8 M-8 -3 H8 M-8 1 H8 M-8 5 H8 M-8 9 H8 M-8 12.5 H8"
          strokeWidth={1.1}
          {...line}
        />
      </g>
    ),
  },
  ladder: {
    label: 'Ladder',
    art: ({ ink }) => (
      <g stroke={ink} {...line}>
        <path d="M-5 -15 V15 M5 -15 V15" strokeWidth={1.8} />
        <path d="M-5 -11 H5 M-5 -6 H5 M-5 -1 H5 M-5 4 H5 M-5 9 H5 M-5 13.5 H5" strokeWidth={1.2} />
      </g>
    ),
  },
  hatch: {
    label: 'Hatch / grate',
    art: ({ ink, paper }) => (
      <g stroke={ink} strokeLinejoin="round">
        <rect x={-8} y={-8} width={16} height={16} fill={paper} strokeWidth={1.8} />
        <path d="M-8 -2.7 H8 M-8 2.7 H8 M-2.7 -8 V8 M2.7 -8 V8" strokeWidth={1.2} {...line} />
      </g>
    ),
  },
  pit: {
    label: 'Pit / hole',
    art: ({ ink, paper }) => (
      <g>
        <path
          d="M-11 -3 L-7.5 -9.5 L-1 -11.5 L6 -9.8 L11.2 -3.5 L10.4 5 L5.2 10.5 L-2 11.4 L-8.6 8.2 L-11.6 2.2 Z"
          fill={paper}
          stroke={ink}
          strokeWidth={1.6}
          strokeLinejoin="round"
        />
        <path
          d="M-7.5 -2 L-4.5 -7 L1 -8.3 L6 -6 L8 -1 L6.8 5 L2 8 L-4 7.6 L-7.4 3.4 Z"
          fill={ink}
          strokeLinejoin="round"
        />
      </g>
    ),
  },
  well: {
    label: 'Well / circle',
    art: ({ ink }) => (
      <g stroke={ink} fill="none">
        <circle cx={0} cy={0} r={13} strokeWidth={2.2} />
        <circle cx={0.3} cy={-0.2} r={10.2} strokeWidth={1} />
      </g>
    ),
  },
  pillar: {
    label: 'Pillar',
    art: ({ ink }) => <circle cx={0} cy={0} r={6} fill={ink} />,
  },
  statue: {
    label: 'Statue',
    art: ({ ink, paper }) => (
      <g>
        <rect x={-8} y={-8} width={16} height={16} fill={paper} stroke={ink} strokeWidth={1.6} />
        <circle cx={0} cy={-3} r={2.4} fill={ink} />
        <path d="M-4.6 5.5 Q-4 -0.5 0 -0.4 Q4 -0.5 4.6 5.5 Z" fill={ink} />
      </g>
    ),
  },
  chest: {
    label: 'Chest',
    art: ({ ink, paper }) => (
      <g stroke={ink} strokeLinejoin="round">
        <rect x={-10} y={-6.5} width={20} height={13} fill={paper} strokeWidth={1.7} />
        <path d="M-10 -1.8 H10" strokeWidth={1.1} {...line} />
        <rect x={-2} y={-3.4} width={4} height={4.4} fill={ink} strokeWidth={0.6} />
      </g>
    ),
  },
  altar: {
    label: 'Altar',
    art: ({ ink, paper }) => (
      <g stroke={ink} strokeLinejoin="round">
        <rect x={-13} y={-7} width={26} height={14} fill={paper} strokeWidth={1.8} />
        <rect x={-10} y={-4} width={20} height={8} fill="none" strokeWidth={0.8} />
        <circle cx={-6.5} cy={0} r={1.6} fill={ink} stroke="none" />
        <circle cx={6.5} cy={0} r={1.6} fill={ink} stroke="none" />
        <path d="M0 -2.8 V2.8 M-2 -0.8 H2" strokeWidth={1.1} {...line} />
      </g>
    ),
  },
  rubble: {
    label: 'Rubble',
    art: ({ ink }) => (
      <g fill={ink}>
        <path d="M-11 -6 L-6.5 -9 L-4 -4.6 L-8.4 -2.4 Z" />
        <path d="M1 -10 L5 -9.2 L4 -6 L0.2 -6.8 Z" />
        <path d="M6 -2 L11 -3.6 L12 1.8 L7.4 2.6 Z" />
        <path d="M-3 0 L1.6 -1.4 L2.6 3 L-1.6 4.2 Z" />
        <path d="M-10.4 5 L-6.4 3.6 L-5.6 8 L-9.6 8.6 Z" />
        <path d="M2.4 7.6 L6.6 6.6 L7 10.6 L3.2 11 Z" />
        <circle cx={-1} cy={10} r={1} />
        <circle cx={9.6} cy={-8.6} r={1.1} />
        <circle cx={-12} cy={1.4} r={0.9} />
      </g>
    ),
  },
  water: {
    label: 'Water',
    art: ({ ink }) => (
      <g stroke={ink} strokeWidth={1.5} {...line}>
        <path d="M-13 -7 q3.25 -3 6.5 0 t6.5 0 t6.5 0 t6.5 0" />
        <path d="M-10 0 q3.25 -3 6.5 0 t6.5 0 t6.5 0" />
        <path d="M-13 7 q3.25 -3 6.5 0 t6.5 0 t6.5 0 t6.5 0" />
      </g>
    ),
  },
  arrow: {
    label: 'Arrow',
    art: ({ ink }) => (
      <g stroke={ink} strokeWidth={1.6} {...line}>
        <path d="M-14 0.6 C-6 -0.8 3 0.8 12.5 0" />
        <path d="M6 -5 L13 0 L6.4 5" />
      </g>
    ),
  },
  'x-marker': {
    label: 'X marker',
    art: ({ ink }) => (
      <g stroke={ink} strokeWidth={2.8} {...line}>
        <path d="M-8 -8 L8.4 8.2 M8 -8.4 L-8.2 8" />
      </g>
    ),
  },
};
