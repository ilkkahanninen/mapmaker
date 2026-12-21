import { create } from 'zustand';
import { produce, type Draft } from 'immer';
import { createEmptyDoc, type Level, type MapDoc, type StampKind } from '../model/types';

export type Tool = 'select' | 'rect' | 'polygon' | 'corridor' | 'pen' | 'stamp' | 'background';
/** The tabs of the Level panel. */
export type LevelTab = 'level' | 'rooms' | 'events' | 'background' | 'map';
/** The tabs of the Room panel. */
export type RoomTab = 'details' | 'adversaries' | 'links';
export type SelKind = 'room' | 'corridor' | 'stamp' | 'scribble';
/** Always refers to something on the current level. */
export type Selection = { kind: SelKind; id: string } | null;

/** What a context menu (right-click or long tap) was opened on. */
export type MenuTarget =
  | { kind: SelKind; id: string }
  | { kind: 'vertex'; id: string; index: number }
  | { kind: 'waypoint'; id: string; index: number }
  | { kind: 'end'; id: string; end: 'from' | 'to' }
  | { kind: 'adversary'; roomId: string; id: string }
  | { kind: 'map' }
  | { kind: 'level'; id: string }
  /** The top bar's dropdowns. */
  | { kind: 'file' }
  | { kind: 'edit' };
export interface ContextMenuState {
  x: number;
  y: number;
  target: MenuTarget;
}

/** screen = world * zoom + (x, y) */
export interface View {
  x: number;
  y: number;
  zoom: number;
}

export interface ChangeOpts {
  /** Record an undo step (default true). Drags pass false after taking their own checkpoint. */
  history?: boolean;
  /** Consecutive changes with the same key within a short window share one undo step (typing, sliders). */
  key?: string;
}

const HISTORY_LIMIT = 200;
const COALESCE_MS = 1500;

export interface State {
  doc: MapDoc;
  past: MapDoc[];
  future: MapDoc[];
  lastKey: string | null;
  lastTime: number;

  /** The level being edited. */
  levelId: string;
  /** Pan/zoom remembered for each level visited (UI state, not undoable). */
  levelViews: Record<string, View>;
  selection: Selection;
  tool: Tool;
  /** The tool was picked after the last selection: the inspector shows the tool's options, if it has any. */
  toolPicked: boolean;
  stampKind: StampKind;
  view: View;
  snap: boolean;
  penSize: number;
  penColor: string;
  /** False until the autosaved document has been restored. */
  ready: boolean;
  /** Incremented to ask the canvas to fit the view to the content. */
  fitRequest: number;
  /** Asks the room inspector to focus its name field. */
  focusName: string | null;
  /** The corridor added last in this session; its width is the width for the next corridor. */
  lastCorridorId: string | null;
  /** The open tab of the Level panel (UI state, kept while selecting things and switching levels). */
  levelTab: LevelTab;
  /** The open context menu, if any (UI state). */
  contextMenu: ContextMenuState | null;
  /** The open tab of the Room panel (UI state, kept while moving between rooms). */
  roomTab: RoomTab;

  change: (recipe: (d: Draft<MapDoc>) => void, opts?: ChangeOpts) => void;
  /** change() scoped to the current level. */
  changeLevel: (recipe: (level: Draft<Level>, d: Draft<MapDoc>) => void, opts?: ChangeOpts) => void;
  checkpoint: () => void;
  undo: () => void;
  redo: () => void;
  replaceDoc: (doc: MapDoc, history: boolean) => void;
  select: (sel: Selection) => void;
  setTool: (tool: Tool) => void;
  setView: (view: View) => void;
  setLevel: (levelId: string) => void;
  requestFit: () => void;
}

export function findLevel(doc: MapDoc, levelId: string): Level {
  return doc.levels.find((l) => l.id === levelId) ?? doc.levels[0];
}

export const currentLevel = (s: Pick<State, 'doc' | 'levelId'>): Level => findLevel(s.doc, s.levelId);

function exists(level: Level, sel: Selection): boolean {
  if (!sel) return true;
  const list =
    sel.kind === 'room'
      ? level.rooms
      : sel.kind === 'corridor'
        ? level.corridors
        : sel.kind === 'stamp'
          ? level.stamps
          : level.scribbles;
  return list.some((x) => x.id === sel.id);
}

/** The level an undo/redo step touched: unchanged levels keep their identity thanks to immer. */
function changedLevelId(from: MapDoc, to: MapDoc, fallback: string): string {
  const before = new Map(from.levels.map((l) => [l.id, l]));
  const changed = to.levels.find((l) => before.get(l.id) !== l);
  if (changed) return changed.id;
  return to.levels.some((l) => l.id === fallback) ? fallback : to.levels[0].id;
}

const initialDoc = createEmptyDoc();

export const useStore = create<State>()((set, get) => {
  /** Swap in a document from history, following the change to its level. */
  const travel = (next: MapDoc, patch: Partial<State>) => {
    const s = get();
    const levelId = changedLevelId(s.doc, next, s.levelId);
    const sameLevel = levelId === s.levelId;
    set({ ...patch, doc: next, lastKey: null });
    if (!sameLevel) get().setLevel(levelId);
    const level = findLevel(next, get().levelId);
    if (!exists(level, get().selection)) set({ selection: null });
  };

  return {
    doc: initialDoc,
    past: [],
    future: [],
    lastKey: null,
    lastTime: 0,

    levelId: initialDoc.levels[0].id,
    levelViews: {},
    selection: null,
    tool: 'select',
    toolPicked: false,
    stampKind: 'door',
    view: { x: 300, y: 200, zoom: 1 },
    snap: false,
    penSize: 4,
    penColor: '#27357e',
    ready: false,
    fitRequest: 0,
    focusName: null,
    lastCorridorId: null,
    levelTab: 'level',
    roomTab: 'details',
    contextMenu: null,

    change(recipe, opts = {}) {
      const { history = true, key } = opts;
      const s = get();
      const next = produce(s.doc, recipe);
      if (next === s.doc) return;
      if (!history) {
        set({ doc: next });
        return;
      }
      const now = Date.now();
      const coalesce = key != null && key === s.lastKey && now - s.lastTime < COALESCE_MS;
      set({
        doc: next,
        past: coalesce ? s.past : [...s.past.slice(-HISTORY_LIMIT + 1), s.doc],
        future: [],
        lastKey: key ?? null,
        lastTime: now,
      });
    },

    changeLevel(recipe, opts) {
      const id = currentLevel(get()).id;
      get().change((d) => {
        const level = d.levels.find((l) => l.id === id);
        if (level) recipe(level, d);
      }, opts);
    },

    checkpoint() {
      const s = get();
      set({ past: [...s.past.slice(-HISTORY_LIMIT + 1), s.doc], future: [], lastKey: null });
    },

    undo() {
      const s = get();
      const prev = s.past[s.past.length - 1];
      if (prev) travel(prev, { past: s.past.slice(0, -1), future: [s.doc, ...s.future] });
    },

    redo() {
      const s = get();
      const next = s.future[0];
      if (next) travel(next, { past: [...s.past, s.doc], future: s.future.slice(1) });
    },

    replaceDoc(doc, history) {
      const s = get();
      set({
        doc,
        past: history ? [...s.past.slice(-HISTORY_LIMIT + 1), s.doc] : [],
        future: [],
        lastKey: null,
        selection: null,
        levelId: doc.levels[0].id,
        levelViews: {},
        lastCorridorId: null,
        contextMenu: null,
      });
    },

    select(selection) {
      set({ selection, toolPicked: false });
    },

    setTool(tool) {
      set({ tool, toolPicked: true });
    },

    setView(view) {
      set({ view });
    },

    setLevel(levelId) {
      const s = get();
      if (levelId === s.levelId || !s.doc.levels.some((l) => l.id === levelId)) return;
      const saved = s.levelViews[levelId];
      set({
        levelViews: { ...s.levelViews, [s.levelId]: s.view },
        levelId,
        selection: null,
        ...(saved ? { view: saved } : {}),
      });
      if (!saved) get().requestFit();
    },

    requestFit() {
      set({ fitRequest: get().fitRequest + 1 });
    },
  };
});
