import {
  DEFAULT_SETTINGS,
  EVENT_DICE,
  newId,
  resizeEntries,
  type Adversary,
  type Anchor,
  STAMP_KINDS,
  type Background,
  type Corridor,
  type EventTable,
  type Level,
  type LevelLink,
  type MapDoc,
  type Room,
  type Scribble,
  type Stamp,
} from './types';

/** The single-map format the first version of the app saved. */
interface DocV1 {
  version: 1;
  title?: string;
  intro?: string;
  rooms?: Room[];
  corridors?: Corridor[];
  scribbles?: Scribble[];
  stamps?: Stamp[];
  background?: Background | null;
  settings?: Partial<MapDoc['settings']>;
}

const arr = <T>(v: T[] | undefined): T[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const fraction = (v: unknown): number | null => (typeof v === 'number' && v >= 0 && v <= 1 ? v : null);
const anchor = (v: unknown): Anchor | null => {
  const a = v as Partial<Anchor> | null | undefined;
  const u = fraction(a?.u);
  const w = fraction(a?.v);
  return u != null && w != null ? { u, v: w } : null;
};

function normalizeAdversary(raw: Partial<Adversary>): Adversary {
  return {
    id: str(raw.id) || newId(),
    name: str(raw.name),
    stats: str(raw.stats),
    description: str(raw.description),
    abilities: str(raw.abilities),
  };
}

/** Rooms saved before adversaries existed get an empty list. */
function normalizeRoom(raw: Room): Room {
  return {
    ...raw,
    name: str(raw.name),
    description: str(raw.description),
    adversaries: arr(raw.adversaries as Partial<Adversary>[] | undefined).map(normalizeAdversary),
  };
}

/** Corridors saved before doors, stairs and one-way passages existed get none of them. */
function normalizeCorridor(raw: Partial<Corridor>): Corridor {
  const from = str(raw.from);
  const to = str(raw.to);
  const end = (v: unknown) => (v === from || v === to ? (v as string) : null);
  const doors = arr(raw.doors as string[] | undefined);
  return {
    id: str(raw.id) || newId(),
    from,
    to,
    width: typeof raw.width === 'number' && raw.width > 0 ? raw.width : DEFAULT_SETTINGS.corridorWidth,
    fromAnchor: anchor(raw.fromAnchor),
    toAnchor: anchor(raw.toAnchor),
    waypoints: arr(raw.waypoints),
    label: str(raw.label),
    doors: [...new Set([from, to])].filter((id) => doors.includes(id)),
    lockedDoors: [...new Set([from, to])].filter((id) => doors.includes(id) && arr(raw.lockedDoors).includes(id)),
    stairsTop: end(raw.stairsTop),
    oneWayTo: end(raw.oneWayTo),
  };
}

function normalizeEventTable(raw: Partial<EventTable>): EventTable {
  const die = (EVENT_DICE as readonly number[]).includes(raw.die as number) ? (raw.die as number) : 6;
  return {
    id: str(raw.id) || newId(),
    title: str(raw.title),
    trigger: str(raw.trigger),
    die,
    entries: resizeEntries(arr(raw.entries).map(str), die),
  };
}

function normalizeLevel(raw: Partial<Level>): Level {
  return {
    id: typeof raw.id === 'string' ? raw.id : newId(),
    name: typeof raw.name === 'string' ? raw.name : '',
    intro: typeof raw.intro === 'string' ? raw.intro : '',
    rooms: arr(raw.rooms).map(normalizeRoom),
    corridors: arr(raw.corridors).map(normalizeCorridor),
    scribbles: arr(raw.scribbles),
    stamps: arr(raw.stamps).filter((s) => (STAMP_KINDS as readonly string[]).includes(s.kind)),
    background: raw.background ?? null,
    eventTables: arr(raw.eventTables).map(normalizeEventTable),
  };
}

/** Validate a saved document, upgrade older versions and fill in anything missing. Throws on garbage. */
export function normalizeDoc(raw: unknown): MapDoc {
  if (!raw || typeof raw !== 'object') throw new Error('Not a map file.');
  const version = (raw as { version?: unknown }).version;

  if (version === 1) {
    const d = raw as DocV1;
    return normalizeDoc({
      version: 2,
      title: d.title,
      levels: [
        {
          id: newId(),
          name: '',
          intro: d.intro,
          rooms: d.rooms,
          corridors: d.corridors,
          scribbles: d.scribbles,
          stamps: d.stamps,
          background: d.background,
        },
      ],
      levelLinks: [],
      settings: d.settings,
    });
  }

  if (version !== 2) throw new Error('Unsupported map file version.');
  const d = raw as Partial<MapDoc>;
  const levels = arr(d.levels).map(normalizeLevel);
  if (!levels.length) levels.push(normalizeLevel({}));

  // Keep only links between existing rooms on different levels.
  const levelOf = new Map<string, string>();
  for (const level of levels) for (const r of level.rooms) levelOf.set(r.id, level.id);
  const levelLinks = arr<LevelLink>(d.levelLinks)
    .filter((l) => levelOf.has(l.from) && levelOf.has(l.to) && levelOf.get(l.from) !== levelOf.get(l.to))
    .map((l) => ({ id: l.id ?? newId(), from: l.from, to: l.to, label: typeof l.label === 'string' ? l.label : '' }));

  return {
    version: 2,
    title: typeof d.title === 'string' ? d.title : 'Untitled Map',
    levels,
    levelLinks,
    settings: { ...DEFAULT_SETTINGS, ...(d.settings ?? {}) },
  };
}
