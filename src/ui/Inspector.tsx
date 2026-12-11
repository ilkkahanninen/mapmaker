import { useEffect, useRef, useState } from 'react';
import { roomLinks, roomNumber, roomTitle } from '../model/links';
import { STAMP_KINDS, type Corridor, type MapDoc, type Room, type Scribble, type Stamp, type StampKind } from '../model/types';
import { STAMPS } from '../stamps/library';
import {
  convertToPolygon,
  deleteSelection,
  moveRoomOrder,
  setBackground,
  setRoomNumber,
  updateRoom,
} from '../store/actions';
import { loadImageFile, pickFile } from '../store/persistence';
import { useStore } from '../store/store';
import { Markdown } from './Markdown';

function MarkdownField({
  value,
  onChange,
  placeholder,
  rows = 10,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  rows?: number;
}) {
  const [preview, setPreview] = useState(false);
  return (
    <div className="md-field">
      <div className="tabs">
        <button className={!preview ? 'active' : ''} onClick={() => setPreview(false)}>
          Write
        </button>
        <button className={preview ? 'active' : ''} onClick={() => setPreview(true)}>
          Preview
        </button>
        <span className="muted small">Markdown</span>
      </div>
      {preview ? (
        <div className="md-preview">{value.trim() ? <Markdown source={value} /> : <p className="muted">Nothing yet.</p>}</div>
      ) : (
        <textarea rows={rows} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      )}
    </div>
  );
}

export function LinkList({
  doc,
  room,
  onPick,
  hideEmpty,
}: {
  doc: MapDoc;
  room: Room;
  onPick?: (id: string) => void;
  hideEmpty?: boolean;
}) {
  const links = roomLinks(doc, room.id);
  if (!links.length) {
    return hideEmpty ? null : <p className="muted small">No corridors. Use the Corridor tool (C) to connect rooms.</p>;
  }
  return (
    <ul className="links">
      {links.map((l) => (
        <li key={l.corridor.id}>
          <span className="arrow">{l.arrow}</span>{' '}
          {onPick ? (
            <button className="link" onClick={() => onPick(l.room.id)}>
              {roomTitle(doc, l.room)}
            </button>
          ) : (
            <span className="ref">{roomTitle(doc, l.room)}</span>
          )}
          {l.corridor.label && <span className="via"> ({l.corridor.label})</span>}
        </li>
      ))}
    </ul>
  );
}

function RoomPanel({ doc, room }: { doc: MapDoc; room: Room }) {
  const focusName = useStore((s) => s.focusName);
  const nameRef = useRef<HTMLInputElement>(null);
  const n = roomNumber(doc, room.id);
  const first = doc.settings.startNumber;
  const last = first + doc.rooms.length - 1;

  useEffect(() => {
    if (focusName === room.id) {
      nameRef.current?.focus();
      nameRef.current?.select();
      useStore.setState({ focusName: null });
    }
  }, [focusName, room.id]);

  return (
    <>
      <div className="panel-head">
        <span className="room-badge">{n}</span>
        <h2>Room</h2>
        <div className="spacer" />
        <button title="Lower number" disabled={n <= first} onClick={() => moveRoomOrder(room.id, -1)}>
          ↑
        </button>
        <input
          className="num-input"
          type="number"
          min={first}
          max={last}
          value={n}
          title="Room number"
          onChange={(e) => e.target.value !== '' && setRoomNumber(room.id, Number(e.target.value))}
        />
        <button title="Higher number" disabled={n >= last} onClick={() => moveRoomOrder(room.id, 1)}>
          ↓
        </button>
      </div>
      <label className="field">
        Name
        <input
          ref={nameRef}
          value={room.name}
          placeholder="e.g. The Pit"
          onChange={(e) => updateRoom(room.id, { name: e.target.value }, `name:${room.id}`)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
      </label>
      <div className="field">
        Description
        <MarkdownField
          value={room.description}
          placeholder={'Markdown, for example:\n\n- **Dark cave** (echo sounds)\n- A crawlway leads north'}
          onChange={(v) => updateRoom(room.id, { description: v }, `desc:${room.id}`)}
        />
      </div>
      <div className="field">
        Links
        <LinkList doc={doc} room={room} onPick={(id) => useStore.getState().select({ kind: 'room', id })} />
      </div>
      <div className="actions">
        {room.shape === 'rect' && (
          <button onClick={() => convertToPolygon(room.id)} title="Edit the corners freely">
            Convert to polygon
          </button>
        )}
        <button className="danger" onClick={deleteSelection}>
          Delete room
        </button>
      </div>
    </>
  );
}

function CorridorPanel({ doc, corridor }: { doc: MapDoc; corridor: Corridor }) {
  const change = useStore((s) => s.change);
  const a = doc.rooms.find((r) => r.id === corridor.from);
  const b = doc.rooms.find((r) => r.id === corridor.to);
  const edit = (fn: (c: Corridor) => void, key?: string) =>
    change(
      (d) => {
        const c = d.corridors.find((x) => x.id === corridor.id);
        if (c) fn(c);
      },
      { key },
    );
  return (
    <>
      <div className="panel-head">
        <h2>
          Corridor {a && roomNumber(doc, a.id)} ↔ {b && roomNumber(doc, b.id)}
        </h2>
      </div>
      <label className="field">
        Label
        <input
          value={corridor.label}
          placeholder="e.g. Crawlway, Secret passage"
          onChange={(e) => edit((c) => (c.label = e.target.value), `clabel:${corridor.id}`)}
        />
        <span className="muted small">Shown after the room in the printed links.</span>
      </label>
      <label className="field">
        <span className="field-row">Width <span className="num">{corridor.width}</span></span>
        <input
          type="range"
          min={4}
          max={80}
          value={corridor.width}
          onChange={(e) => edit((c) => (c.width = Number(e.target.value)), `cwidth:${corridor.id}`)}
        />
      </label>
      <p className="muted small">
        Drag the round handles to bend the corridor. Double-click or Alt-click a bend to remove it.
      </p>
      <div className="actions">
        {corridor.waypoints.length > 0 && <button onClick={() => edit((c) => (c.waypoints = []))}>Straighten</button>}
        <button className="danger" onClick={deleteSelection}>
          Delete corridor
        </button>
      </div>
    </>
  );
}

function StampPanel({ stamp }: { stamp: Stamp }) {
  const change = useStore((s) => s.change);
  const edit = (fn: (s: Stamp) => void, key?: string) =>
    change(
      (d) => {
        const s = d.stamps.find((x) => x.id === stamp.id);
        if (s) fn(s);
      },
      { key },
    );
  return (
    <>
      <div className="panel-head">
        <h2>{STAMPS[stamp.kind].label}</h2>
      </div>
      <label className="field">
        Object
        <select value={stamp.kind} onChange={(e) => edit((s) => (s.kind = e.target.value as StampKind))}>
          {STAMP_KINDS.map((k) => (
            <option key={k} value={k}>
              {STAMPS[k].label}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span className="field-row">Rotation <span className="num">{Math.round(stamp.rotation)}°</span></span>
        <input
          type="range"
          min={-180}
          max={180}
          step={15}
          value={stamp.rotation}
          onChange={(e) => edit((s) => (s.rotation = Number(e.target.value)), `srot:${stamp.id}`)}
        />
      </label>
      <label className="field">
        <span className="field-row">Size <span className="num">{stamp.scale.toFixed(2)}×</span></span>
        <input
          type="range"
          min={0.25}
          max={6}
          step={0.05}
          value={stamp.scale}
          onChange={(e) => edit((s) => (s.scale = Number(e.target.value)), `sscale:${stamp.id}`)}
        />
      </label>
      <div className="actions">
        <button onClick={() => edit((s) => (s.rotation = s.rotation >= 90 ? s.rotation - 270 : s.rotation + 90))}>
          Rotate 90°
        </button>
        <button className="danger" onClick={deleteSelection}>
          Delete
        </button>
      </div>
    </>
  );
}

function ScribblePanel({ scribble }: { scribble: Scribble }) {
  const change = useStore((s) => s.change);
  const edit = (fn: (s: Scribble) => void, key?: string) =>
    change(
      (d) => {
        const s = d.scribbles.find((x) => x.id === scribble.id);
        if (s) fn(s);
      },
      { key },
    );
  return (
    <>
      <div className="panel-head">
        <h2>Scribble</h2>
      </div>
      <label className="field">
        Colour
        <input type="color" value={scribble.color} onChange={(e) => edit((s) => (s.color = e.target.value), `scol:${scribble.id}`)} />
      </label>
      <label className="field">
        <span className="field-row">Thickness <span className="num">{scribble.size}</span></span>
        <input
          type="range"
          min={1}
          max={24}
          step={0.5}
          value={scribble.size}
          onChange={(e) => edit((s) => (s.size = Number(e.target.value)), `ssize:${scribble.id}`)}
        />
      </label>
      <div className="actions">
        <button className="danger" onClick={deleteSelection}>
          Delete
        </button>
      </div>
    </>
  );
}

function BackgroundSection({ doc }: { doc: MapDoc }) {
  const change = useStore((s) => s.change);
  const bg = doc.background;
  const [error, setError] = useState<string | null>(null);

  const upload = async () => {
    const file = await pickFile('image/*');
    if (!file) return;
    try {
      setError(null);
      const img = await loadImageFile(file);
      const keep = bg ?? { x: 0, y: 0, scale: 1, opacity: 1, locked: false };
      setBackground({ ...img, x: keep.x, y: keep.y, scale: keep.scale, opacity: keep.opacity, locked: keep.locked });
      useStore.getState().requestFit();
    } catch {
      setError('Could not read that image. Try a JPEG or PNG.');
    }
  };

  return (
    <section className="section">
      <h3>Background image</h3>
      {!bg ? (
        <>
          <button onClick={upload}>Upload image…</button>
          <p className="muted small">A painting or texture to lay the rooms over. It is printed with the map.</p>
        </>
      ) : (
        <>
          <img className="bg-thumb" src={bg.dataUrl} alt="" />
          <label className="field">
            <span className="field-row">Opacity <span className="num">{Math.round(bg.opacity * 100)}%</span></span>
            <input
              type="range"
              min={0.05}
              max={1}
              step={0.05}
              value={bg.opacity}
              onChange={(e) =>
                change(
                  (d) => {
                    if (d.background) d.background.opacity = Number(e.target.value);
                  },
                  { key: 'bg-opacity' },
                )
              }
            />
          </label>
          <label className="field">
            <span className="field-row">Scale <span className="num">{bg.scale.toFixed(2)}×</span></span>
            <input
              type="range"
              min={-3}
              max={3}
              step={0.01}
              value={Math.log2(bg.scale)}
              onChange={(e) =>
                change(
                  (d) => {
                    if (d.background) d.background.scale = 2 ** Number(e.target.value);
                  },
                  { key: 'bg-scale' },
                )
              }
            />
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={bg.locked}
              onChange={(e) =>
                change((d) => {
                  if (d.background) d.background.locked = e.target.checked;
                })
              }
            />
            Locked
          </label>
          <p className="muted small">Use the Background tool (B) to drag it and scroll to scale.</p>
          <div className="actions">
            <button onClick={upload}>Replace…</button>
            <button className="danger" onClick={() => setBackground(null)}>
              Remove
            </button>
          </div>
        </>
      )}
      {error && <p className="error small">{error}</p>}
    </section>
  );
}

function MapPanel({ doc }: { doc: MapDoc }) {
  const change = useStore((s) => s.change);
  const s = doc.settings;
  return (
    <>
      <div className="panel-head">
        <h2>Map</h2>
      </div>
      <div className="field">
        Introduction
        <MarkdownField
          rows={4}
          value={doc.intro}
          placeholder="Printed under the title on the map page."
          onChange={(v) =>
            change(
              (d) => {
                d.intro = v;
              },
              { key: 'intro' },
            )
          }
        />
      </div>

      <BackgroundSection doc={doc} />

      <section className="section">
        <h3>Rooms</h3>
        {doc.rooms.length ? (
          <ol className="room-list">
            {doc.rooms.map((r, i) => (
              <li key={r.id}>
                <button className="link" onClick={() => useStore.getState().select({ kind: 'room', id: r.id })}>
                  <span className="room-num">{i + s.startNumber}</span> {r.name || <span className="muted">Unnamed</span>}
                </button>
              </li>
            ))}
          </ol>
        ) : (
          <p className="muted small">No rooms yet. Draw one with the Rectangle (R) or Polygon (P) tool.</p>
        )}
      </section>

      <section className="section">
        <h3>Style</h3>
        <div className="grid2">
          <label className="field">
            Numbering starts at
            <select
              value={s.startNumber}
              onChange={(e) =>
                change((d) => {
                  d.settings.startNumber = Number(e.target.value) as 0 | 1;
                })
              }
            >
              <option value={0}>0</option>
              <option value={1}>1</option>
            </select>
          </label>
          <label className="field">
            Number size
            <input
              type="number"
              min={8}
              max={60}
              value={s.numberSize}
              onChange={(e) =>
                change(
                  (d) => {
                    d.settings.numberSize = Number(e.target.value) || 18;
                  },
                  { key: 'numsize' },
                )
              }
            />
          </label>
          <label className="field">
            Paper
            <input
              type="color"
              value={s.paperColor}
              onChange={(e) =>
                change(
                  (d) => {
                    d.settings.paperColor = e.target.value;
                  },
                  { key: 'paper' },
                )
              }
            />
          </label>
          <label className="field">
            Ink
            <input
              type="color"
              value={s.inkColor}
              onChange={(e) =>
                change(
                  (d) => {
                    d.settings.inkColor = e.target.value;
                  },
                  { key: 'ink' },
                )
              }
            />
          </label>
          <label className="field">
            Print page
            <select
              value={s.pageSize}
              onChange={(e) =>
                change((d) => {
                  d.settings.pageSize = e.target.value as 'A4' | 'Letter';
                })
              }
            >
              <option>A4</option>
              <option>Letter</option>
            </select>
          </label>
        </div>
      </section>
    </>
  );
}

export function Inspector() {
  const doc = useStore((s) => s.doc);
  const sel = useStore((s) => s.selection);

  let body = <MapPanel doc={doc} />;
  if (sel?.kind === 'room') {
    const room = doc.rooms.find((r) => r.id === sel.id);
    if (room) body = <RoomPanel key={room.id} doc={doc} room={room} />;
  } else if (sel?.kind === 'corridor') {
    const c = doc.corridors.find((x) => x.id === sel.id);
    if (c) body = <CorridorPanel doc={doc} corridor={c} />;
  } else if (sel?.kind === 'stamp') {
    const s = doc.stamps.find((x) => x.id === sel.id);
    if (s) body = <StampPanel stamp={s} />;
  } else if (sel?.kind === 'scribble') {
    const s = doc.scribbles.find((x) => x.id === sel.id);
    if (s) body = <ScribblePanel scribble={s} />;
  }

  return (
    <aside className="inspector">
      {sel && (
        <button className="back link" onClick={() => useStore.getState().select(null)}>
          ← Map settings
        </button>
      )}
      {body}
    </aside>
  );
}
