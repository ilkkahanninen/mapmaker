export type Pt = { x: number; y: number };

/** A creature or NPC that belongs to a room. Not drawn on the map; printed as a stat block in the key. */
export interface Adversary {
  id: string;
  name: string;
  /** One line, e.g. "STR 2, DEX 2, WIL 10, 2 hp. Does not attack normally." */
  stats: string;
  /** Markdown, e.g. "Driven by desire to be left alone." */
  description: string;
  /** Markdown, e.g. "**Psychic Scream:** All in the same room lose d6 WIL…" */
  abilities: string;
}

interface RoomBase {
  id: string;
  name: string;
  /** Markdown */
  description: string;
  adversaries: Adversary[];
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

/**
 * Where a corridor end sits inside its room, as fractions (0–1) of the room's bounding box,
 * so the end keeps its relative place when the room is moved or resized.
 */
export interface Anchor {
  u: number;
  v: number;
}

export interface Corridor {
  id: string;
  from: string;
  to: string;
  width: number;
  /** Where the corridor starts in the `from` room; null for the room's centre. */
  fromAnchor: Anchor | null;
  /** Where the corridor ends in the `to` room; null for the room's centre. */
  toAnchor: Anchor | null;
  /** Bend points between the two ends. */
  waypoints: Pt[];
  label: string;
  /** Rooms (from and/or to) the corridor enters through a door, drawn where it meets the wall. */
  doors: string[];
  /** Which of those doors are locked. */
  lockedDoors: string[];
  /** Stairs along the corridor: the room at their top (from or to), or null for none. */
  stairsTop: string | null;
  /** One-way passage: the room it leads to (from or to), or null for both ways. */
  oneWayTo: string | null;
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

/** Dice an event table can use; the table has one row per face. */
export const EVENT_DICE = [4, 6, 8, 10, 12, 20] as const;

/** A random event table of a level, e.g. "New room, loitering or noise, roll d6". */
export interface EventTable {
  id: string;
  title: string;
  /** When to roll, e.g. "New room, loitering or noise". */
  trigger: string;
  /** One of EVENT_DICE. */
  die: number;
  /** Inline markdown; entries[i] is the result for a roll of i + 1. Always `die` long. */
  entries: string[];
}

/** One floor of the dungeon: its own map, background and rooms. */
export interface Level {
  id: string;
  name: string;
  /** Markdown shown under the level's title on its printed map page. */
  intro: string;
  rooms: Room[];
  corridors: Corridor[];
  scribbles: Scribble[];
  stamps: Stamp[];
  background: Background | null;
  eventTables: EventTable[];
}

/** A hand-made connection between rooms on different levels (stairs, chutes, ladders…). */
export interface LevelLink {
  id: string;
  from: string;
  to: string;
  label: string;
}

export interface MapDoc {
  version: 2;
  title: string;
  /** Top to bottom. */
  levels: Level[];
  levelLinks: LevelLink[];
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

export const newId = (): string => crypto.randomUUID();

export function createAdversary(): Adversary {
  return { id: newId(), name: '', stats: '', description: '', abilities: '' };
}

export function createLevel(name = ''): Level {
  return {
    id: newId(),
    name,
    intro: '',
    rooms: [],
    corridors: [],
    scribbles: [],
    stamps: [],
    background: null,
    eventTables: [],
  };
}

export function createEventTable(): EventTable {
  return { id: newId(), title: 'Random events', trigger: '', die: 6, entries: Array(6).fill('') };
}

/** Pad with empty rows or drop rows from the end so the table has `die` rows. */
export function resizeEntries(entries: string[], die: number): string[] {
  return Array.from({ length: die }, (_, i) => entries[i] ?? '');
}

export function createEmptyDoc(): MapDoc {
  return {
    version: 2,
    title: 'Untitled Map',
    levels: [createLevel()],
    levelLinks: [],
    settings: { ...DEFAULT_SETTINGS },
  };
}
