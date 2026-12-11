export type Pt = { x: number; y: number };

interface RoomBase {
  id: string;
  name: string;
  /** Markdown */
  description: string;
}

export interface RectRoom extends RoomBase {
  shape: 'rect';
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PolyRoom extends RoomBase {
  shape: 'polygon';
  points: Pt[];
}

export type Room = RectRoom | PolyRoom;

export interface Corridor {
  id: string;
  from: string;
  to: string;
  width: number;
  /** Bend points between the two room centres. */
  waypoints: Pt[];
  label: string;
}

/** [x, y, pressure] */
export type StrokePoint = [number, number, number];

export interface Scribble {
  id: string;
  points: StrokePoint[];
  size: number;
  color: string;
}

export const STAMP_KINDS = [
  'door',
  'double-door',
  'secret-door',
  'locked-door',
  'portcullis',
  'stairs',
  'ladder',
  'hatch',
  'pit',
  'well',
  'pillar',
  'statue',
  'chest',
  'altar',
  'rubble',
  'water',
  'arrow',
  'x-marker',
] as const;

export type StampKind = (typeof STAMP_KINDS)[number];

export interface Stamp {
  id: string;
  kind: StampKind;
  x: number;
  y: number;
  /** Degrees */
  rotation: number;
  scale: number;
}

export interface Background {
  dataUrl: string;
  /** Natural pixel size of the image. */
  width: number;
  height: number;
  x: number;
  y: number;
  scale: number;
  opacity: number;
  locked: boolean;
}

export interface Settings {
  startNumber: 0 | 1;
  paperColor: string;
  inkColor: string;
  pageSize: 'A4' | 'Letter';
  corridorWidth: number;
  numberSize: number;
}

export interface MapDoc {
  version: 1;
  title: string;
  /** Markdown shown under the title on the printed map page. */
  intro: string;
  rooms: Room[];
  corridors: Corridor[];
  scribbles: Scribble[];
  stamps: Stamp[];
  background: Background | null;
  settings: Settings;
}

export const DEFAULT_SETTINGS: Settings = {
  startNumber: 1,
  paperColor: '#f1ead9',
  inkColor: '#27357e',
  pageSize: 'A4',
  corridorWidth: 28,
  numberSize: 18,
};

export function createEmptyDoc(): MapDoc {
  return {
    version: 1,
    title: 'Untitled Map',
    intro: '',
    rooms: [],
    corridors: [],
    scribbles: [],
    stamps: [],
    background: null,
    settings: { ...DEFAULT_SETTINGS },
  };
}

export const newId = (): string => crypto.randomUUID();
