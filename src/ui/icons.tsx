import type { ReactElement } from 'react';
import type { Tool } from '../store/store';

const base = {
  width: 20,
  height: 20,
  viewBox: '0 0 20 20',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.6,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

export const TOOL_ICONS: Record<Tool, ReactElement> = {
  select: (
    <svg {...base}>
      <path d="M5 3 L5 16 L8.6 12.6 L11 17.5 L13 16.6 L10.7 11.8 L15.5 11.6 Z" fill="currentColor" fillOpacity={0.12} />
    </svg>
  ),
  rect: (
    <svg {...base}>
      <rect x={3.5} y={5} width={13} height={10} fill="currentColor" fillOpacity={0.12} />
    </svg>
  ),
  polygon: (
    <svg {...base}>
      <path d="M3.5 7 L9 3.5 L16.5 6 L15 15.5 L6 16 Z" fill="currentColor" fillOpacity={0.12} />
    </svg>
  ),
  corridor: (
    <svg {...base}>
      <path d="M7 8 L13 12" strokeWidth={4} strokeOpacity={0.35} />
      <rect x={2.5} y={3.5} width={6} height={6} />
      <rect x={11.5} y={10.5} width={6} height={6} />
    </svg>
  ),
  pen: (
    <svg {...base}>
      <path d="M3 14 C5 8 7 16 9.5 10 S13 5 14 9 S16 13 17 11" />
    </svg>
  ),
  stamp: (
    <svg {...base}>
      <rect x={4} y={4} width={12} height={12} />
      <path d="M4 8 H16 M4 12 H16 M8 4 V16 M12 4 V16" strokeWidth={1} />
    </svg>
  ),
  background: (
    <svg {...base}>
      <rect x={2.5} y={4} width={15} height={12} rx={1} />
      <path d="M3 14 L8 9 L11.5 12.5 L13.5 10.5 L17 14" />
      <circle cx={13} cy={7.5} r={1.3} />
    </svg>
  ),
};
