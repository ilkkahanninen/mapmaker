import { useCallback, useEffect, useRef, useState } from 'react';
import {
  anchorAt,
  clamp,
  dist,
  labelPoint,
  levelBounds,
  movedRoom,
  polygonPath,
  polylinePath,
  resizeRect,
  roomAt,
  roomOutline,
  snapValue,
  STAMP_RADIUS,
} from '../model/geometry';
import type { Background, Corridor, Level, Pt, RectRoom, Room, Scribble, Stamp, StrokePoint } from '../model/types';
import {
  addCorridor,
  addPolyRoom,
  addRectRoom,
  addScribble,
  addStamp,
  deletePolygonPoint,
  deleteSelection,
  duplicateSelection,
  nudgeSelection,
  removeCorridorBend,
  restackStamp,
  setCorridorEnd,
  transferAdversary,
} from '../store/actions';
import { adversaryInitial, roomMarkers } from '../model/markers';
import { LONG_TAP_MS, closeContextMenu, openContextMenu } from '../ui/Menus';
import { displayArrow, firstNumber, LEVEL_DOWN, LEVEL_UP, levelLabel, levelLinkArrows } from '../model/links';
import { noticeAnchor, roomNotices } from '../model/notices';
import { placeContents, roomContents, type RoomContents } from '../model/objects';
import { currentLevel, useStore, type MenuTarget, type SelKind, type View } from '../store/store';
import { registerShortcut } from '@ds/components/keys.js';
import { SelectionOverlay } from './Handles';
import { MapLayers } from './MapLayers';
import { scribblePath } from './strokes';

type Session =
  | { type: 'pan'; cx: number; cy: number; view: View }
  | {
      type: 'move';
      kind: SelKind;
      id: string;
      start: Pt;
      orig: Room | Stamp | Scribble | Corridor;
      /** A room's objects and ink, which move with it. */
      contents?: RoomContents;
      moved: boolean;
    }
  | { type: 'resize'; id: string; dir: string; orig: RectRoom; moved: boolean }
  | { type: 'vertex'; id: string; index: number; moved: boolean }
  | { type: 'waypoint'; id: string; index: number; moved: boolean }
  | { type: 'end'; id: string; end: 'from' | 'to'; moved: boolean }
  | { type: 'rotate'; id: string; moved: boolean }
  | { type: 'scale'; id: string; moved: boolean }
  | { type: 'rect'; start: Pt }
  | { type: 'corridor'; from: string }
  | { type: 'pen'; points: StrokePoint[] }
  | { type: 'bg'; start: Pt; orig: Background; moved: boolean }
  | { type: 'adversary'; roomId: string; id: string; start: Pt; moved: boolean };

type Preview =
  | { type: 'rect'; a: Pt; b: Pt }
  | { type: 'corridor'; from: Pt; to: Pt; target: Pt | null }
  | { type: 'pen'; points: StrokePoint[] }
  | null;

const NON_TEXT_INPUTS = new Set(['checkbox', 'radio', 'range', 'color', 'button', 'submit', 'reset', 'file']);

const DRAG_THRESHOLD = 3;

function begin(s: { moved: boolean }) {
  if (!s.moved) {
    s.moved = true;
    useStore.getState().checkpoint();
  }
}

function snapPt(p: Pt): Pt {
  return useStore.getState().snap ? { x: snapValue(p.x), y: snapValue(p.y) } : p;
}

export function MapCanvas() {
  const svgRef = useRef<SVGSVGElement>(null);
  const doc = useStore((s) => s.doc);
  const level = useStore(currentLevel);
  const view = useStore((s) => s.view);
  const tool = useStore((s) => s.tool);
  const selection = useStore((s) => s.selection);
  const fitRequest = useStore((s) => s.fitRequest);
  const penSize = useStore((s) => s.penSize);
  const penColor = useStore((s) => s.penColor);

  const [preview, setPreview] = useState<Preview>(null);
  const [poly, setPoly] = useState<Pt[]>([]);
  const [hover, setHover] = useState<Pt | null>(null);
  const [panning, setPanning] = useState(false);
  const [spaceHeld, setSpaceHeld] = useState(false);
  /** Room whose notice mark is hovered, for the tooltip. */
  const [noticeRoom, setNoticeRoom] = useState<string | null>(null);
  /** Adversary token under the pointer, for its name. */
  const [advTip, setAdvTip] = useState<{ roomId: string; id: string } | null>(null);
  /** An adversary being dragged to another room: where it is and the room it would go to. */
  const [advDrag, setAdvDrag] = useState<{ roomId: string; id: string; x: number; y: number; over: string | null } | null>(null);
  const session = useRef<Session | null>(null);
  const lastDown = useRef({ t: 0, x: 0, y: 0 });
  const lastPointerType = useRef('mouse');
  /** A touch held still: when the timer fires, it opens the context menu. */
  const longTap = useRef<{ timer: number; x: number; y: number } | null>(null);
  const polyRef = useRef(poly);
  polyRef.current = poly;
  const spaceRef = useRef(false);

  const toWorld = useCallback((clientX: number, clientY: number): Pt => {
    const r = svgRef.current!.getBoundingClientRect();
    const v = useStore.getState().view;
    return { x: (clientX - r.left - v.x) / v.zoom, y: (clientY - r.top - v.y) / v.zoom };
  }, []);

  const zoomAt = useCallback((sx: number, sy: number, factor: number) => {
    const v = useStore.getState().view;
    const zoom = clamp(v.zoom * factor, 0.1, 8);
    const k = zoom / v.zoom;
    useStore.getState().setView({ zoom, x: sx - (sx - v.x) * k, y: sy - (sy - v.y) * k });
  }, []);

  const finishPolygon = useCallback(() => {
    const pts = polyRef.current.filter((p, i, arr) => i === 0 || dist(p, arr[i - 1]) > 2);
    if (pts.length >= 3) addPolyRoom(pts);
    setPoly([]);
    setHover(null);
  }, []);

  // Fit the view to the content when asked.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || !fitRequest) return;
    const b = levelBounds(currentLevel(useStore.getState()));
    const w = svg.clientWidth;
    const h = svg.clientHeight;
    if (!b) {
      useStore.getState().setView({ x: w / 2, y: h / 2, zoom: 1 });
      return;
    }
    const pad = 60;
    const bw = Math.max(b.maxX - b.minX, 1);
    const bh = Math.max(b.maxY - b.minY, 1);
    const zoom = clamp(Math.min((w - pad * 2) / bw, (h - pad * 2) / bh), 0.1, 3);
    useStore.getState().setView({
      zoom,
      x: w / 2 - ((b.minX + b.maxX) / 2) * zoom,
      y: h / 2 - ((b.minY + b.maxY) / 2) * zoom,
    });
  }, [fitRequest]);

  // Trackpad-friendly wheel: scroll pans, pinch / ctrl+wheel zooms. Background tool: wheel scales the image.
  useEffect(() => {
    const svg = svgRef.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      // The map moves as a page scrolls, and a context menu closes then.
      closeContextMenu();
      const st = useStore.getState();
      const r = svg.getBoundingClientRect();
      const sx = e.clientX - r.left;
      const sy = e.clientY - r.top;
      if (e.ctrlKey || e.metaKey) {
        zoomAt(sx, sy, Math.exp(-e.deltaY * 0.01));
        return;
      }
      const bg = currentLevel(st).background;
      if (st.tool === 'background' && bg && !bg.locked) {
        const p = toWorld(e.clientX, e.clientY);
        const k = Math.exp(-e.deltaY * 0.002);
        const scale = clamp(bg.scale * k, 0.02, 20);
        const kk = scale / bg.scale;
        st.changeLevel(
          (d) => {
            if (!d.background) return;
            d.background.scale = scale;
            d.background.x = p.x - (p.x - bg.x) * kk;
            d.background.y = p.y - (p.y - bg.y) * kk;
          },
          { key: 'bg-wheel' },
        );
        return;
      }
      st.setView({ ...st.view, x: st.view.x - e.deltaX, y: st.view.y - e.deltaY });
    };
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }, [toWorld, zoomAt]);

  // Keys. The tools, Fit, Snap and zoom are their buttons' own (data-ds-shortcut) and work while focus is in
  // the map's pane. The map's own keys work while the map has focus, and the shortcut overlay lists them.
  useEffect(() => {
    const svg = svgRef.current!;
    const st = useStore.getState;
    const drawingPolygon = () => st().tool === 'polygon' && polyRef.current.length > 0;
    const escape = () => {
      if (drawingPolygon()) {
        setPoly([]);
        setHover(null);
      } else if (session.current) {
        session.current = null;
        setPreview(null);
        setAdvDrag(null);
      } else st().select(null);
    };
    const remove = () => {
      if (drawingPolygon()) setPoly((p) => p.slice(0, -1));
      else deleteSelection();
    };
    const nudge = (dx: number, dy: number) => () => {
      if (st().selection) nudgeSelection(dx, dy);
    };
    const toLevel = (step: number) => () => {
      const s = st();
      const next = s.doc.levels[s.doc.levels.findIndex((l) => l.id === currentLevel(s).id) + step];
      if (next) s.setLevel(next.id);
    };
    const onMap = { group: 'Map', scope: svg };
    const ARROWS = [
      ['ArrowLeft', 'left', -1, 0],
      ['ArrowRight', 'right', 1, 0],
      ['ArrowUp', 'up', 0, -1],
      ['ArrowDown', 'down', 0, 1],
    ] as const;
    const removers = [
      registerShortcut({ ...onMap, keys: 'Space', name: 'Pan the map while held', run: () => {
        spaceRef.current = true;
        setSpaceHeld(true);
      } }),
      registerShortcut({ ...onMap, keys: 'Escape', name: 'Cancel, or clear the selection', run: escape }),
      registerShortcut({ ...onMap, keys: 'Delete', name: 'Delete the selection', run: remove }),
      registerShortcut({ ...onMap, keys: 'Backspace', name: 'Delete the selection', run: remove }),
      registerShortcut({ ...onMap, keys: 'Enter', name: 'Finish the polygon', run: () => drawingPolygon() && finishPolygon() }),
      ...ARROWS.flatMap(([key, way, dx, dy]) => [
        registerShortcut({ ...onMap, keys: key, name: `Move the selection ${way}`, run: nudge(dx, dy) }),
        registerShortcut({ ...onMap, keys: `Shift+${key}`, name: `Move the selection ${way} by 10`, run: nudge(dx * 10, dy * 10) }),
      ]),
      registerShortcut({ group: 'Map', scope: '#map-pane', keys: 'PageUp', name: 'Previous level', run: toLevel(-1) }),
      registerShortcut({ group: 'Map', scope: '#map-pane', keys: 'PageDown', name: 'Next level', run: toLevel(1) }),
    ];

    // Keys with a modifier that act on the selection, and leaving a text field.
    const onKeyDown = (e: KeyboardEvent) => {
      // The design system's keys have run this key's command already (Undo and Redo are the Edit
      // menu's), or it belongs to an open menu or dialog.
      if (e.defaultPrevented || document.querySelector('dialog:modal')) return;
      const el = e.target as HTMLElement;
      if (el.closest?.('[role="menu"]')) return;
      const typing = !!el.closest?.('input, textarea, select, [contenteditable="true"]');
      const mod = e.metaKey || e.ctrlKey;
      const s = st();
      const key = e.key.toLowerCase();

      // Ctrl+Y redoes too, everywhere but in text fields, which have their own undo.
      const textField =
        el.matches?.('textarea, [contenteditable="true"]') ||
        (el instanceof HTMLInputElement && !NON_TEXT_INPUTS.has(el.type));
      if (mod && key === 'y' && !textField) {
        e.preventDefault();
        s.redo();
        return;
      }
      if (typing) {
        // Escape leaves the field for the map, where the map's keys work again.
        if (e.key === 'Escape') svg.focus();
        return;
      }
      if (mod && key === 'd') {
        e.preventDefault();
        duplicateSelection();
        return;
      }
      // Drawing order of objects: ⌘↑/⌘↓ one step, ⇧⌘↑/⇧⌘↓ to the front or back.
      if (mod && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && s.selection?.kind === 'stamp') {
        e.preventDefault();
        const up = e.key === 'ArrowUp';
        restackStamp(s.selection.id, e.shiftKey ? (up ? 'front' : 'back') : up ? 'forward' : 'backward');
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === ' ') {
        spaceRef.current = false;
        setSpaceHeld(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      for (const r of removers) r();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [finishPolygon]);

  // Drop an unfinished polygon when switching tools or levels.
  useEffect(() => {
    setPoly([]);
    setHover(null);
  }, [tool, level.id]);

  const startPan = (e: React.PointerEvent) => {
    session.current = { type: 'pan', cx: e.clientX, cy: e.clientY, view: useStore.getState().view };
    setPanning(true);
  };

  /** Open the context menu for what's under the pointer: a handle, a map item or the map itself. */
  const openMenuAt = (x: number, y: number, el: Element) => {
    const st = useStore.getState();
    if (st.tool === 'polygon' && polyRef.current.length) return;
    const sel = st.selection;
    const handleEl = el.closest('[data-handle]') as SVGElement | null;
    const hitEl = el.closest('[data-kind]') as SVGElement | null;
    let target: MenuTarget;
    if (handleEl && sel) {
      const h = handleEl.dataset.handle;
      const index = Number(handleEl.dataset.index);
      if (h === 'vertex') target = { kind: 'vertex', id: sel.id, index };
      else if (h === 'waypoint') target = { kind: 'waypoint', id: sel.id, index };
      else if (h === 'end') target = { kind: 'end', id: sel.id, end: index === 0 ? 'from' : 'to' };
      else target = sel;
    } else if (hitEl?.dataset.kind === 'adversary' && hitEl.dataset.id && hitEl.dataset.room) {
      target = { kind: 'adversary', roomId: hitEl.dataset.room, id: hitEl.dataset.id };
      st.select({ kind: 'room', id: hitEl.dataset.room });
    } else if (hitEl && hitEl.dataset.kind !== 'background' && hitEl.dataset.id) {
      target = { kind: hitEl.dataset.kind as SelKind, id: hitEl.dataset.id };
      st.select(target);
    } else {
      st.select(null);
      target = { kind: 'map' };
    }
    setAdvTip(null);
    openContextMenu(x, y, target);
  };

  const cancelLongTap = () => {
    if (longTap.current) clearTimeout(longTap.current.timer);
    longTap.current = null;
  };

  const onContextMenu = (e: React.MouseEvent<SVGSVGElement>) => {
    e.preventDefault();
    // On touch screens the long tap opens the menu (see onPointerDown).
    if (lastPointerType.current !== 'mouse') return;
    session.current = null;
    setPanning(false);
    openMenuAt(e.clientX, e.clientY, e.target as Element);
  };

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    lastPointerType.current = e.pointerType;
    // A second finger is a gesture, not a long tap.
    const secondTouch = !!longTap.current;
    cancelLongTap();
    // The map takes focus, so its keys work. A press draws no focus ring, as on any control.
    svgRef.current?.focus({ preventScroll: true, focusVisible: false });
    const st = useStore.getState();
    const svg = svgRef.current!;
    const now = performance.now();
    const last = lastDown.current;
    const isDouble = now - last.t < 350 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 6;
    lastDown.current = { t: isDouble ? 0 : now, x: e.clientX, y: e.clientY };

    if (e.button !== 0 && e.button !== 1) return;
    e.preventDefault();
    svg.setPointerCapture(e.pointerId);
    if (e.button === 1 || spaceRef.current) return startPan(e);

    const target = e.target as Element;
    const handleEl = target.closest('[data-handle]') as SVGElement | null;
    const hitEl = target.closest('[data-kind]') as SVGElement | null;
    const hitKind = hitEl?.dataset.kind;
    const hitId = hitEl?.dataset.id;
    const p = toWorld(e.clientX, e.clientY);
    const level = currentLevel(st);

    // Holding a touch still opens the context menu, dropping whatever the touch started. Not
    // where a touch makes something at once (placing an object, a polygon corner, a new corner
    // or bend on an edge handle).
    const h = handleEl?.dataset.handle;
    if (e.pointerType !== 'mouse' && !secondTouch && st.tool !== 'stamp' && st.tool !== 'polygon' && h !== 'mid' && h !== 'wmid') {
      const { clientX: x, clientY: y } = e;
      longTap.current = {
        x,
        y,
        timer: window.setTimeout(() => {
          longTap.current = null;
          if (session.current?.type === 'pan') setPanning(false);
          session.current = null;
          setPreview(null);
          setAdvDrag(null);
          openMenuAt(x, y, target);
        }, LONG_TAP_MS),
      };
    }

    switch (st.tool) {
      case 'select': {
        const sel = st.selection;
        if (handleEl && sel) {
          const h = handleEl.dataset.handle;
          const index = Number(handleEl.dataset.index);
          if (h === 'resize') {
            const room = level.rooms.find((r) => r.id === sel.id);
            if (room?.shape === 'rect') {
              session.current = { type: 'resize', id: sel.id, dir: handleEl.dataset.dir!, orig: room, moved: false };
            }
          } else if (h === 'vertex') {
            if (e.altKey || isDouble) deletePolygonPoint(sel.id, index);
            else session.current = { type: 'vertex', id: sel.id, index, moved: false };
          } else if (h === 'mid') {
            st.changeLevel((d) => {
              const r = d.rooms.find((x) => x.id === sel.id);
              if (r?.shape === 'polygon') r.points.splice(index + 1, 0, snapPt(p));
            });
            session.current = { type: 'vertex', id: sel.id, index: index + 1, moved: true };
          } else if (h === 'waypoint') {
            if (e.altKey || isDouble) removeCorridorBend(sel.id, index);
            else session.current = { type: 'waypoint', id: sel.id, index, moved: false };
          } else if (h === 'end') {
            const end = index === 0 ? 'from' : 'to';
            if (e.altKey || isDouble) setCorridorEnd(sel.id, end, null);
            else session.current = { type: 'end', id: sel.id, end, moved: false };
          } else if (h === 'wmid') {
            st.changeLevel((d) => {
              d.corridors.find((x) => x.id === sel.id)?.waypoints.splice(index, 0, snapPt(p));
            });
            session.current = { type: 'waypoint', id: sel.id, index, moved: true };
          } else if (h === 'rotate') {
            session.current = { type: 'rotate', id: sel.id, moved: false };
          } else if (h === 'scale') {
            session.current = { type: 'scale', id: sel.id, moved: false };
          }
          return;
        }
        // An adversary token: click to show it in its room's panel, drag it to another room.
        if (hitKind === 'adversary' && hitId && hitEl?.dataset.room) {
          session.current = { type: 'adversary', roomId: hitEl.dataset.room, id: hitId, start: p, moved: false };
          setAdvTip(null);
          return;
        }
        if (hitKind && hitKind !== 'background' && hitId) {
          const kind = hitKind as SelKind;
          const list: (Room | Stamp | Scribble | Corridor)[] = {
            room: level.rooms,
            corridor: level.corridors,
            stamp: level.stamps,
            scribble: level.scribbles,
          }[kind];
          const orig = list.find((x) => x.id === hitId);
          if (!orig) return;
          st.select({ kind, id: hitId });
          if (isDouble && kind === 'room') useStore.setState({ focusName: hitId, roomTab: 'details' });
          const contents = kind === 'room' ? roomContents(level, hitId) : undefined;
          session.current = { type: 'move', kind, id: hitId, start: p, orig, contents, moved: false };
          return;
        }
        st.select(null);
        return startPan(e);
      }

      case 'rect': {
        const a = snapPt(p);
        session.current = { type: 'rect', start: a };
        setPreview({ type: 'rect', a, b: a });
        return;
      }

      case 'polygon': {
        const q = snapPt(p);
        const pts = polyRef.current;
        if (pts.length >= 3 && (isDouble || dist(q, pts[0]) * st.view.zoom < 10)) return finishPolygon();
        if (isDouble) return;
        setPoly([...pts, q]);
        setHover(q);
        return;
      }

      case 'corridor': {
        const room = roomAt(level, p);
        if (!room) return;
        session.current = { type: 'corridor', from: room.id };
        setPreview({ type: 'corridor', from: labelPoint(room), to: p, target: null });
        return;
      }

      case 'pen': {
        const points: StrokePoint[] = [[p.x, p.y, e.pressure || 0.5]];
        session.current = { type: 'pen', points };
        setPreview({ type: 'pen', points });
        return;
      }

      case 'stamp': {
        const id = addStamp(st.stampKind, snapPt(p));
        const stamp = currentLevel(useStore.getState()).stamps.find((s) => s.id === id)!;
        // Keep dragging the freshly placed stamp; it was already recorded in history.
        session.current = { type: 'move', kind: 'stamp', id, start: p, orig: stamp, moved: true };
        return;
      }

      case 'background': {
        const bg = level.background;
        if (bg && !bg.locked) session.current = { type: 'bg', start: p, orig: bg, moved: false };
        else startPan(e);
        return;
      }
    }
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const lt = longTap.current;
    if (lt && Math.hypot(e.clientX - lt.x, e.clientY - lt.y) > 8) cancelLongTap();
    const s = session.current;
    const st = useStore.getState();
    if (!s) {
      if (st.tool === 'polygon' && polyRef.current.length) setHover(snapPt(toWorld(e.clientX, e.clientY)));
      return;
    }
    const p = toWorld(e.clientX, e.clientY);

    switch (s.type) {
      case 'pan':
        st.setView({ ...s.view, x: s.view.x + e.clientX - s.cx, y: s.view.y + e.clientY - s.cy });
        return;

      case 'adversary': {
        if (!s.moved && dist(p, s.start) * st.view.zoom < DRAG_THRESHOLD) return;
        s.moved = true;
        const over = roomAt(currentLevel(st), p);
        setAdvDrag({ roomId: s.roomId, id: s.id, x: p.x, y: p.y, over: over && over.id !== s.roomId ? over.id : null });
        return;
      }

      case 'move': {
        let dx = p.x - s.start.x;
        let dy = p.y - s.start.y;
        if (!s.moved && Math.hypot(dx, dy) * st.view.zoom < DRAG_THRESHOLD) return;
        begin(s);
        if (st.snap) {
          // Snap the item's anchor point, keeping the grab offset.
          const o = s.orig;
          const anchor: Pt =
            s.kind === 'room'
              ? roomOutline(o as Room)[0]
              : s.kind === 'stamp'
                ? (o as Stamp)
                : s.kind === 'scribble'
                  ? { x: (o as Scribble).points[0][0], y: (o as Scribble).points[0][1] }
                  : ((o as Corridor).waypoints[0] ?? { x: 0, y: 0 });
          dx = snapValue(anchor.x + dx) - anchor.x;
          dy = snapValue(anchor.y + dy) - anchor.y;
        }
        const { kind, id, orig, contents } = s;
        st.changeLevel(
          (d) => {
            if (kind === 'room') {
              const i = d.rooms.findIndex((r) => r.id === id);
              if (i >= 0) d.rooms[i] = movedRoom(orig as Room, dx, dy);
              if (contents) placeContents(d as Level, contents, dx, dy);
            } else if (kind === 'stamp') {
              const t = d.stamps.find((x) => x.id === id);
              const o = orig as Stamp;
              if (t) {
                t.x = o.x + dx;
                t.y = o.y + dy;
              }
            } else if (kind === 'scribble') {
              const t = d.scribbles.find((x) => x.id === id);
              if (t) t.points = (orig as Scribble).points.map(([x, y, pr]) => [x + dx, y + dy, pr]);
            } else {
              const t = d.corridors.find((x) => x.id === id);
              if (t) t.waypoints = (orig as Corridor).waypoints.map((q) => ({ x: q.x + dx, y: q.y + dy }));
            }
          },
          { history: false },
        );
        return;
      }

      case 'resize': {
        begin(s);
        const next = resizeRect(s.orig, s.dir, snapPt(p));
        st.changeLevel(
          (d) => {
            const i = d.rooms.findIndex((r) => r.id === s.id);
            if (i >= 0) d.rooms[i] = next;
          },
          { history: false },
        );
        return;
      }

      case 'vertex': {
        begin(s);
        const q = snapPt(p);
        st.changeLevel(
          (d) => {
            const r = d.rooms.find((x) => x.id === s.id);
            if (r?.shape === 'polygon' && r.points[s.index]) r.points[s.index] = q;
          },
          { history: false },
        );
        return;
      }

      case 'waypoint': {
        begin(s);
        const q = snapPt(p);
        st.changeLevel(
          (d) => {
            const c = d.corridors.find((x) => x.id === s.id);
            if (c && c.waypoints[s.index]) c.waypoints[s.index] = q;
          },
          { history: false },
        );
        return;
      }

      case 'end': {
        // The end stays inside its room, half the corridor's width from the walls: dragged
        // outside, it follows along the inside of the nearest wall.
        const level = currentLevel(st);
        const c = level.corridors.find((x) => x.id === s.id);
        const room = c && level.rooms.find((r) => r.id === (s.end === 'from' ? c.from : c.to));
        const anchor = room && anchorAt(room, snapPt(p), c.width / 2);
        if (!anchor) return;
        begin(s);
        st.changeLevel(
          (d) => {
            const t = d.corridors.find((x) => x.id === s.id);
            if (t) t[s.end === 'from' ? 'fromAnchor' : 'toAnchor'] = anchor;
          },
          { history: false },
        );
        return;
      }

      case 'rotate': {
        const stamp = currentLevel(st).stamps.find((x) => x.id === s.id);
        if (!stamp) return;
        begin(s);
        let deg = (Math.atan2(p.y - stamp.y, p.x - stamp.x) * 180) / Math.PI + 90;
        if (!e.altKey) deg = Math.round(deg / 15) * 15;
        deg = ((((deg + 180) % 360) + 360) % 360) - 180;
        st.changeLevel(
          (d) => {
            const t = d.stamps.find((x) => x.id === s.id);
            if (t) t.rotation = deg;
          },
          { history: false },
        );
        return;
      }

      case 'scale': {
        const stamp = currentLevel(st).stamps.find((x) => x.id === s.id);
        if (!stamp) return;
        begin(s);
        const scale = clamp(Math.round((dist(p, stamp) / (STAMP_RADIUS * 1.15)) * 20) / 20, 0.25, 10);
        st.changeLevel(
          (d) => {
            const t = d.stamps.find((x) => x.id === s.id);
            if (t) t.scale = scale;
          },
          { history: false },
        );
        return;
      }

      case 'rect':
        setPreview({ type: 'rect', a: s.start, b: snapPt(p) });
        return;

      case 'corridor': {
        const from = currentLevel(st).rooms.find((r) => r.id === s.from);
        const target = roomAt(currentLevel(st), p);
        if (from) {
          setPreview({
            type: 'corridor',
            from: labelPoint(from),
            to: p,
            target: target && target.id !== s.from ? labelPoint(target) : null,
          });
        }
        return;
      }

      case 'pen': {
        const events = e.nativeEvent.getCoalescedEvents?.() ?? [e.nativeEvent];
        for (const ev of events.length ? events : [e.nativeEvent]) {
          const q = toWorld(ev.clientX, ev.clientY);
          s.points.push([q.x, q.y, ev.pressure || 0.5]);
        }
        setPreview({ type: 'pen', points: [...s.points] });
        return;
      }

      case 'bg': {
        begin(s);
        const dx = p.x - s.start.x;
        const dy = p.y - s.start.y;
        st.changeLevel(
          (d) => {
            if (d.background) {
              d.background.x = s.orig.x + dx;
              d.background.y = s.orig.y + dy;
            }
          },
          { history: false },
        );
        return;
      }
    }
  };

  const onPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    cancelLongTap();
    const s = session.current;
    session.current = null;
    if (!s) return;
    const st = useStore.getState();
    const p = toWorld(e.clientX, e.clientY);
    switch (s.type) {
      case 'pan':
        setPanning(false);
        break;
      case 'rect': {
        const b = snapPt(p);
        const x = Math.min(s.start.x, b.x);
        const y = Math.min(s.start.y, b.y);
        const w = Math.abs(b.x - s.start.x);
        const h = Math.abs(b.y - s.start.y);
        if (w >= 8 && h >= 8) addRectRoom(x, y, w, h);
        setPreview(null);
        break;
      }
      case 'corridor': {
        const target = roomAt(currentLevel(st), p);
        if (target && target.id !== s.from) addCorridor(s.from, target.id);
        setPreview(null);
        break;
      }
      case 'pen':
        if (s.points.length) addScribble(s.points, st.penSize, st.penColor);
        setPreview(null);
        break;
      case 'adversary': {
        setAdvDrag(null);
        if (!s.moved) {
          st.select({ kind: 'room', id: s.roomId });
          useStore.setState({ roomTab: 'adversaries' });
          break;
        }
        const target = roomAt(currentLevel(st), p);
        if (target) transferAdversary(s.roomId, s.id, target.id);
        break;
      }
    }
  };

  const onPointerCancel = () => {
    cancelLongTap();
    setAdvDrag(null);
    if (session.current?.type === 'pan') setPanning(false);
    session.current = null;
    setPreview(null);
  };

  const cursor =
    panning ? 'grabbing' : spaceHeld ? 'grab' : tool === 'select' ? 'default' : tool === 'background' ? 'move' : 'crosshair';
  const z = view.zoom;
  const first = firstNumber(doc, level.id);
  const { numberSize, paperColor } = doc.settings;

  const notices = level.rooms.flatMap((r, i) => {
    const list = roomNotices(r, doc);
    if (!list.length) return [];
    const number = first + i;
    return [{ room: r, number, list, at: noticeAnchor(labelPoint(r), number, numberSize) }];
  });
  const tip = notices.find((n) => n.room.id === noticeRoom);

  return (
    <>
      <svg
        ref={svgRef}
        className="map-canvas"
        tabIndex={0}
        aria-label={`Map of ${levelLabel(doc, level)}`}
        style={{
          cursor,
          backgroundSize: `${20 * z}px ${20 * z}px`,
          backgroundPosition: `${view.x}px ${view.y}px`,
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onContextMenu={onContextMenu}
      >
        <g transform={`translate(${view.x} ${view.y}) scale(${z})`}>
          <MapLayers level={level} settings={doc.settings} firstNumber={first} />

          {/* Editor-only markers below each room's number (never printed): links to other levels
              and adversaries. Hover a token for its name, drag it to another room. */}
          <g>
            {level.rooms.map((r) => {
              const arrows = levelLinkArrows(doc, r.id) ?? [];
              const markers = roomMarkers(r, { up: arrows.includes(LEVEL_UP), down: arrows.includes(LEVEL_DOWN) }, numberSize);
              return markers.map((m) => {
                if (m.type === 'link') {
                  return (
                    <g key={`${r.id}:${m.dir}`} pointerEvents="none" data-marker="link">
                      <rect
                        x={m.x - m.w / 2}
                        y={m.y - m.h / 2}
                        width={m.w}
                        height={m.h}
                        rx={m.h / 2}
                        fill="#1f6feb"
                        stroke={paperColor}
                        strokeWidth={m.h * 0.11}
                      />
                      <text x={m.x} y={m.y} textAnchor="middle" dominantBaseline="central" fill="#fff" fontSize={m.h * 0.7} fontWeight={700}>
                        {displayArrow(m.dir === 'up' ? LEVEL_UP : LEVEL_DOWN)}
                      </text>
                    </g>
                  );
                }
                const a = r.adversaries.find((x) => x.id === m.id)!;
                return (
                  <g
                    key={m.id}
                    className="adversary-token"
                    data-kind="adversary"
                    data-id={m.id}
                    data-room={r.id}
                    role="img"
                    aria-label={a.name.trim() || 'Unnamed adversary'}
                    opacity={advDrag?.id === m.id ? 0.3 : 1}
                    style={tool === 'select' ? { cursor: 'grab' } : undefined}
                    onPointerEnter={(e) => {
                      if (!e.buttons) setAdvTip({ roomId: r.id, id: m.id });
                    }}
                    onPointerLeave={() => setAdvTip((t) => (t?.id === m.id ? null : t))}
                  >
                    <circle cx={m.x} cy={m.y} r={m.r} fill="#a3332b" stroke={paperColor} strokeWidth={m.r * 0.22} />
                    <text
                      x={m.x}
                      y={m.y}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill="#fff"
                      fontSize={m.r * 1.15}
                      fontWeight={700}
                      fontFamily="system-ui, sans-serif"
                      pointerEvents="none"
                    >
                      {adversaryInitial(a.name)}
                    </text>
                  </g>
                );
              });
            })}
          </g>

          {/* Editor-only notices for rooms missing a title or description (never printed).
              They count as part of the room, so clicking one selects or drags the room. */}
          <g>
            {notices.map(({ room, number, list, at }) => (
              <g
                key={room.id}
                className="room-notice"
                data-kind="room"
                data-id={room.id}
                role="img"
                aria-label={`Room ${number}: ${list.join(', ')}`}
                onPointerEnter={(e) => {
                  if (!e.buttons) setNoticeRoom(room.id);
                }}
                onPointerLeave={() => setNoticeRoom((id) => (id === room.id ? null : id))}
                onPointerDown={() => setNoticeRoom(null)}
              >
                <circle cx={at.x} cy={at.y} r={at.r} fill="#c2610c" stroke={paperColor} strokeWidth={at.r * 0.22} />
                <path
                  d={`M${at.x} ${at.y - at.r * 0.5} V${at.y + at.r * 0.1} M${at.x} ${at.y + at.r * 0.5} v0`}
                  stroke="#fff"
                  strokeWidth={at.r * 0.3}
                  strokeLinecap="round"
                  pointerEvents="none"
                />
              </g>
            ))}
          </g>

          {advDrag && <AdversaryDrag level={level} drag={advDrag} numberSize={numberSize} paperColor={paperColor} zoom={z} />}

          <SelectionOverlay level={level} selection={selection} zoom={z} interactive={tool === 'select'} />

          {preview?.type === 'rect' && (
            <rect
              x={Math.min(preview.a.x, preview.b.x)}
              y={Math.min(preview.a.y, preview.b.y)}
              width={Math.abs(preview.b.x - preview.a.x)}
              height={Math.abs(preview.b.y - preview.a.y)}
              fill={doc.settings.paperColor}
              fillOpacity={0.75}
              stroke="#1f6feb"
              strokeWidth={1.5 / z}
              strokeDasharray={`${5 / z} ${3.5 / z}`}
              pointerEvents="none"
            />
          )}

          {preview?.type === 'corridor' && (
            <path
              d={polylinePath([preview.from, preview.target ?? preview.to])}
              stroke={doc.settings.paperColor}
              strokeOpacity={0.8}
              strokeWidth={doc.settings.corridorWidth}
              fill="none"
              pointerEvents="none"
              style={{ filter: 'drop-shadow(0 0 1px #1f6feb)' }}
            />
          )}

          {preview?.type === 'pen' && (
            <path d={scribblePath(preview.points, penSize, false)} fill={penColor} pointerEvents="none" />
          )}

          {tool === 'polygon' && poly.length > 0 && (
            <g pointerEvents="none">
              <path
                d={polylinePath(hover ? [...poly, hover] : poly)}
                fill={doc.settings.paperColor}
                fillOpacity={0.6}
                stroke="#1f6feb"
                strokeWidth={1.5 / z}
                strokeDasharray={`${5 / z} ${3.5 / z}`}
              />
              {poly.map((q, i) => (
                <circle
                  key={i}
                  cx={q.x}
                  cy={q.y}
                  r={(i === 0 ? 6 : 3.5) / z}
                  fill={i === 0 ? '#fff' : '#1f6feb'}
                  stroke="#1f6feb"
                  strokeWidth={1.5 / z}
                />
              ))}
            </g>
          )}
        </g>
      </svg>
      {advTip && !advDrag && <AdversaryTip level={level} tip={advTip} view={view} numberSize={numberSize} />}
      {tip && (
        <NoticeTip
          x={view.x + tip.at.x * z}
          y={view.y + tip.at.y * z}
          r={tip.at.r * z}
          number={tip.number}
          name={tip.room.name}
          list={tip.list}
        />
      )}
    </>
  );
}

/** Tooltip over a notice mark; flips below the mark near the top edge. */
function NoticeTip(props: { x: number; y: number; r: number; number: number; name: string; list: string[] }) {
  const below = props.y - props.r < 70;
  const title = props.name.trim() ? `${props.number}: ${props.name.trim()}` : `Room ${props.number}`;
  return (
    <div
      className={`notice-tip${below ? ' below' : ''}`}
      role="tooltip"
      style={{ left: props.x, top: below ? props.y + props.r : props.y - props.r }}
    >
      <strong>{title}</strong>
      <ul>
        {props.list.map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>
    </div>
  );
}

/** A dragged adversary token under the pointer, and the room it would move to. */
function AdversaryDrag(props: {
  level: Level;
  drag: { roomId: string; id: string; x: number; y: number; over: string | null };
  numberSize: number;
  paperColor: string;
  zoom: number;
}) {
  const { drag, numberSize } = props;
  const from = props.level.rooms.find((r) => r.id === drag.roomId);
  const a = from?.adversaries.find((x) => x.id === drag.id);
  const over = props.level.rooms.find((r) => r.id === drag.over);
  if (!a) return null;
  const r = numberSize * 0.36;
  return (
    <g pointerEvents="none">
      {over && (
        <path
          d={polygonPath(roomOutline(over))}
          fill="rgba(163, 51, 43, 0.08)"
          stroke="#a3332b"
          strokeWidth={2 / props.zoom}
          strokeDasharray={`${6 / props.zoom} ${4 / props.zoom}`}
        />
      )}
      <circle cx={drag.x} cy={drag.y} r={r} fill="#a3332b" stroke={props.paperColor} strokeWidth={r * 0.22} />
      <text x={drag.x} y={drag.y} textAnchor="middle" dominantBaseline="central" fill="#fff" fontSize={r * 1.15} fontWeight={700} fontFamily="system-ui, sans-serif">
        {adversaryInitial(a.name)}
      </text>
    </g>
  );
}

/** The name of the adversary token under the pointer. */
function AdversaryTip(props: { level: Level; tip: { roomId: string; id: string }; view: View; numberSize: number }) {
  const room = props.level.rooms.find((r) => r.id === props.tip.roomId);
  const a = room?.adversaries.find((x) => x.id === props.tip.id);
  if (!room || !a) return null;
  const doc = useStore.getState().doc;
  const arrows = levelLinkArrows(doc, room.id) ?? [];
  const m = roomMarkers(room, { up: arrows.includes(LEVEL_UP), down: arrows.includes(LEVEL_DOWN) }, props.numberSize).find(
    (x) => x.type === 'adversary' && x.id === a.id,
  );
  if (!m || m.type !== 'adversary') return null;
  const { zoom } = props.view;
  const x = props.view.x + m.x * zoom;
  const top = props.view.y + (m.y - m.r) * zoom;
  const below = top < 70;
  return (
    <div
      className={`notice-tip adversary-tip${below ? ' below' : ''}`}
      role="tooltip"
      style={{ left: x, top: below ? props.view.y + (m.y + m.r) * zoom : top }}
    >
      {a.name.trim() || 'Unnamed adversary'}
    </div>
  );
}
