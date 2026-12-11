import { create } from 'zustand';
import { produce, type Draft } from 'immer';
import { createEmptyDoc, type MapDoc, type StampKind } from '../model/types';

export type Tool = 'select' | 'rect' | 'polygon' | 'corridor' | 'pen' | 'stamp' | 'background';
export type SelKind = 'room' | 'corridor' | 'stamp' | 'scribble';
export type Selection = { kind: SelKind; id: string } | null;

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

  selection: Selection;
  tool: Tool;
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

  change: (recipe: (d: Draft<MapDoc>) => void, opts?: ChangeOpts) => void;
  checkpoint: () => void;
  undo: () => void;
  redo: () => void;
  replaceDoc: (doc: MapDoc, history: boolean) => void;
  select: (sel: Selection) => void;
  setTool: (tool: Tool) => void;
  setView: (view: View) => void;
  requestFit: () => void;
}

function exists(doc: MapDoc, sel: Selection): boolean {
  if (!sel) return true;
  const list =
    sel.kind === 'room'
      ? doc.rooms
      : sel.kind === 'corridor'
        ? doc.corridors
        : sel.kind === 'stamp'
          ? doc.stamps
          : doc.scribbles;
  return list.some((x) => x.id === sel.id);
}

export const useStore = create<State>()((set, get) => ({
  doc: createEmptyDoc(),
  past: [],
  future: [],
  lastKey: null,
  lastTime: 0,

  selection: null,
  tool: 'select',
  stampKind: 'door',
  view: { x: 300, y: 200, zoom: 1 },
  snap: false,
  penSize: 4,
  penColor: '#27357e',
  ready: false,
  fitRequest: 0,
  focusName: null,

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

  checkpoint() {
    const s = get();
    set({ past: [...s.past.slice(-HISTORY_LIMIT + 1), s.doc], future: [], lastKey: null });
  },

  undo() {
    const s = get();
    const prev = s.past[s.past.length - 1];
    if (!prev) return;
    set({
      doc: prev,
      past: s.past.slice(0, -1),
      future: [s.doc, ...s.future],
      lastKey: null,
      selection: exists(prev, s.selection) ? s.selection : null,
    });
  },

  redo() {
    const s = get();
    const next = s.future[0];
    if (!next) return;
    set({
      doc: next,
      past: [...s.past, s.doc],
      future: s.future.slice(1),
      lastKey: null,
      selection: exists(next, s.selection) ? s.selection : null,
    });
  },

  replaceDoc(doc, history) {
    const s = get();
    set({
      doc,
      past: history ? [...s.past.slice(-HISTORY_LIMIT + 1), s.doc] : [],
      future: [],
      lastKey: null,
      selection: null,
    });
  },

  select(selection) {
    set({ selection });
  },

  setTool(tool) {
    set({ tool });
  },

  setView(view) {
    set({ view });
  },

  requestFit() {
    set({ fitRequest: get().fitRequest + 1 });
  },
}));
