import { formatShortcut } from '@ds/components/keys.js';
import { announce } from '@ds/components/status.js';
import { levelLabel, roomTitle } from '../model/links';
import { stackNeighbours } from '../model/objects';
import { STAMPS } from '../stamps/library';
import {
  centreCorridorEnds,
  convertToPolygon,
  deleteLevel,
  deletePolygonPoint,
  deleteSelection,
  duplicateAdversary,
  duplicateSelection,
  removeAdversary,
  removeCorridorBend,
  restackStamp,
  setBackground,
  setCorridorEnd,
  straightenCorridor,
} from '../store/actions';
import { currentLevel, useStore, type MenuTarget, type SelKind } from '../store/store';
import { newMap, openMap, saveMap } from './fileCommands';
import { uploadBackground } from './uploadBackground';

export interface MenuItem {
  label: string;
  /** The keys that run the same command, in the design system's notation, such as "Mod+D". */
  keys?: string;
  disabled?: boolean;
  run: () => void;
}
export type MenuEntry = MenuItem | 'separator';

const SEP = 'separator' as const;

/** Drop separators at the ends and next to each other. */
function tidy(entries: MenuEntry[]): MenuEntry[] {
  const out: MenuEntry[] = [];
  for (const e of entries) {
    if (e === SEP && (!out.length || out[out.length - 1] === SEP)) continue;
    out.push(e);
  }
  if (out[out.length - 1] === SEP) out.pop();
  return out;
}

function deleteLevelItem(levelId: string): MenuItem[] {
  const { doc } = useStore.getState();
  const level = doc.levels.find((l) => l.id === levelId);
  if (!level || doc.levels.length < 2) return [];
  return [
    {
      label: 'Delete level',
      run: () => {
        const rooms = level.rooms.length;
        const what = rooms ? ` and its ${rooms} room${rooms === 1 ? '' : 's'}` : '';
        // Undo brings it back, so it goes at once and the status line says so (owner, 2026-12-20).
        deleteLevel(level.id);
        announce(`Deleted ${levelLabel(doc, level)}${what}. Undo (${formatShortcut('Mod+Z')}) brings it back.`, { tone: 'info' });
      },
    },
  ];
}

/** The commands for something on the map: select it, then act on the selection. */
function itemEntries(kind: SelKind, id: string): MenuEntry[] {
  const s = useStore.getState();
  const level = currentLevel(s);
  const select = () => s.select({ kind, id });
  const duplicate: MenuItem = { label: 'Duplicate', keys: 'Mod+D', run: () => (select(), duplicateSelection()) };
  const remove = (label: string): MenuItem => ({ label, keys: 'Backspace', run: () => (select(), deleteSelection()) });
  switch (kind) {
    case 'room': {
      const r = level.rooms.find((x) => x.id === id);
      if (!r) return [];
      return [
        duplicate,
        ...(r.shape === 'rect' ? [{ label: 'Convert to polygon', run: () => convertToPolygon(id) }] : []),
        SEP,
        remove('Delete room'),
      ];
    }
    case 'corridor': {
      const c = level.corridors.find((x) => x.id === id);
      if (!c) return [];
      return [
        { label: 'Straighten', disabled: !c.waypoints.length, run: () => straightenCorridor(id) },
        { label: 'Centre ends', disabled: !c.fromAnchor && !c.toAnchor, run: () => centreCorridorEnds(id) },
        SEP,
        remove('Delete corridor'),
      ];
    }
    case 'stamp': {
      const t = level.stamps.find((x) => x.id === id);
      if (!t) return [];
      const { below, above } = stackNeighbours(level.stamps, id);
      return [
        { label: 'Bring to front', keys: 'Mod+Shift+ArrowUp', disabled: !above, run: () => restackStamp(id, 'front') },
        { label: 'Bring forward', keys: 'Mod+ArrowUp', disabled: !above, run: () => restackStamp(id, 'forward') },
        { label: 'Send backward', keys: 'Mod+ArrowDown', disabled: !below, run: () => restackStamp(id, 'backward') },
        { label: 'Send to back', keys: 'Mod+Shift+ArrowDown', disabled: !below, run: () => restackStamp(id, 'back') },
        SEP,
        duplicate,
        SEP,
        remove(`Delete ${STAMPS[t.kind].label.toLowerCase()}`),
      ];
    }
    case 'scribble':
      return level.scribbles.some((x) => x.id === id) ? [duplicate, SEP, remove('Delete scribble')] : [];
  }
}

/** The menu for what was right-clicked or long-tapped, built from the current state. */
export function menuEntries(target: MenuTarget): MenuEntry[] {
  const s = useStore.getState();
  const level = currentLevel(s);
  switch (target.kind) {
    case 'room':
    case 'corridor':
    case 'stamp':
    case 'scribble':
      return tidy(itemEntries(target.kind, target.id));
    case 'vertex': {
      const r = level.rooms.find((x) => x.id === target.id);
      if (r?.shape !== 'polygon') return [];
      return tidy([
        { label: 'Delete corner', disabled: r.points.length <= 3, run: () => deletePolygonPoint(r.id, target.index) },
        SEP,
        ...itemEntries('room', r.id),
      ]);
    }
    case 'waypoint':
      return tidy([
        { label: 'Remove bend', run: () => removeCorridorBend(target.id, target.index) },
        SEP,
        ...itemEntries('corridor', target.id),
      ]);
    case 'end': {
      const c = level.corridors.find((x) => x.id === target.id);
      if (!c) return [];
      const anchor = target.end === 'from' ? c.fromAnchor : c.toAnchor;
      const room = level.rooms.find((r) => r.id === (target.end === 'from' ? c.from : c.to));
      return tidy([
        {
          label: room ? `Centre in ${roomTitle(s.doc, room)}` : 'Centre this end',
          disabled: !anchor,
          run: () => setCorridorEnd(c.id, target.end, null),
        },
        SEP,
        ...itemEntries('corridor', c.id),
      ]);
    }
    case 'map': {
      const bg = level.background;
      const upload = async () => {
        const error = await uploadBackground();
        if (error) announce(error, { level: 'alert', tone: 'danger' });
      };
      return tidy([
        { label: bg ? 'Replace background image…' : 'Upload background image…', run: upload },
        ...(bg ? [{ label: 'Remove background image', run: () => setBackground(null) }] : []),
        SEP,
        ...deleteLevelItem(level.id),
      ]);
    }
    case 'adversary':
      return level.rooms.find((r) => r.id === target.roomId)?.adversaries.some((a) => a.id === target.id)
        ? [
            { label: 'Duplicate', run: () => duplicateAdversary(target.roomId, target.id) },
            SEP,
            { label: 'Delete adversary', run: () => removeAdversary(target.roomId, target.id) },
          ]
        : [];
    case 'level':
      return tidy(deleteLevelItem(target.id));
    case 'file':
      return [
        { label: 'New map', run: newMap },
        { label: 'Open…', run: openMap },
        { label: 'Save', run: saveMap },
      ];
    case 'edit':
      return [
        { label: 'Undo', keys: 'Mod+Z', disabled: !s.past.length, run: s.undo },
        { label: 'Redo', keys: 'Mod+Shift+Z', disabled: !s.future.length, run: s.redo },
      ];
  }
}
