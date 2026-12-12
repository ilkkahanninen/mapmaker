import { useEffect, useRef, useState } from 'react';
import { displayArrow, firstNumber, levelLabel, roomIndex, roomLinks, roomNumber, roomTitle } from '../model/links';
import {
  EVENT_DICE,
  STAMP_KINDS,
  type Adversary,
  type Corridor,
  type EventTable,
  type Level,
  type MapDoc,
  type Room,
  type Scribble,
  type Stamp,
  type StampKind,
} from '../model/types';
import { stackNeighbours } from '../model/objects';
import { STAMPS } from '../stamps/library';
import {
  addAdversary,
  addEventTable,
  addLevelLink,
  convertToPolygon,
  deleteLevel,
  deleteSelection,
  goToRoom,
  moveAdversary,
  moveEventTable,
  moveLevel,
  moveRoomOrder,
  removeAdversary,
  removeEventTable,
  removeLevelLink,
  restackStamp,
  setBackground,
  setCorridorDoor,
  setCorridorOneWay,
  setCorridorStairs,
  setCorridorWidth,
  setEventTableDie,
  setRoomNumber,
  updateAdversary,
  updateEventEntry,
  updateEventTable,
  updateLevel,
  updateLevelLink,
  updateRoom,
} from '../store/actions';
import { loadImageFile, pickFile } from '../store/persistence';
import { currentLevel, useStore } from '../store/store';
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

/**
 * A room's links: corridors on its level (8-way arrows) and links to other levels (⇊ / ⇈).
 * In the inspector (editable) the rooms are clickable and level links get a label field and a remove button.
 */
export function LinkList({
  doc,
  room,
  editable,
  hideEmpty,
}: {
  doc: MapDoc;
  room: Room;
  editable?: boolean;
  hideEmpty?: boolean;
}) {
  const links = roomLinks(doc, room.id);
  if (!links.length) {
    return hideEmpty ? null : (
      <p className="muted small">No links yet. Connect rooms with the Corridor tool (C), or link a room on another level below.</p>
    );
  }
  return (
    <ul className="links">
      {links.map((l) => {
        const levelName = l.kind === 'level' ? levelLabel(doc, l.level) : '';
        const via = [levelName, l.label, ...l.features].filter(Boolean).join(' · ');
        return (
          <li key={l.id} className={l.kind}>
            <span className="arrow" title={l.kind === 'level' ? 'To another level' : undefined}>
              {displayArrow(l.arrow)}
            </span>{' '}
            {editable ? (
              <button className="link" onClick={() => goToRoom(l.room.id)}>
                {roomTitle(doc, l.room)}
              </button>
            ) : (
              <span className="ref">{roomTitle(doc, l.room)}</span>
            )}
            {editable && l.kind === 'level' ? (
              <>
                <span className="via"> ({levelName})</span>
                <span className="link-edit">
                  <input
                    value={l.label}
                    placeholder="Label, e.g. Chute"
                    aria-label="Link label"
                    onChange={(e) => updateLevelLink(l.id, e.target.value)}
                  />
                  <button className="icon" title="Remove this link" aria-label="Remove link" onClick={() => removeLevelLink(l.id)}>
                    ✕
                  </button>
                </span>
              </>
            ) : (
              via && <span className="via"> ({via})</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Pick a room on another level to link to (stairs, chutes, ladders…). */
function LevelLinkPicker({ doc, room }: { doc: MapDoc; room: Room }) {
  const [target, setTarget] = useState('');
  const [label, setLabel] = useState('');
  const own = roomIndex(doc).get(room.id)?.level.id;
  const others = doc.levels.filter((l) => l.id !== own);
  if (!others.length) {
    return <p className="muted small">Add another level with the + tab under the map to link rooms between levels.</p>;
  }
  const linked = new Set(
    roomLinks(doc, room.id)
      .filter((l) => l.kind === 'level')
      .map((l) => l.room.id),
  );
  const add = () => {
    if (addLevelLink(room.id, target, label)) {
      setTarget('');
      setLabel('');
    }
  };
  return (
    <div className="level-link-picker">
      <select value={target} onChange={(e) => setTarget(e.target.value)} aria-label="Room on another level">
        <option value="">Choose a room…</option>
        {others.map((l) => {
          const rooms = l.rooms.filter((r) => !linked.has(r.id));
          return (
            <optgroup key={l.id} label={levelLabel(doc, l)}>
              {rooms.length ? (
                rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {roomTitle(doc, r)}
                  </option>
                ))
              ) : (
                <option disabled>No rooms to link</option>
              )}
            </optgroup>
          );
        })}
      </select>
      <div className="row">
        <input
          value={label}
          placeholder="Label (optional), e.g. Chute"
          aria-label="Link label"
          onChange={(e) => setLabel(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && target && add()}
        />
        <button disabled={!target} onClick={add}>
          Link
        </button>
      </div>
    </div>
  );
}

/** Edits one adversary of a room. They are not drawn on the map; the key prints them as stat blocks. */
function AdversaryEditor({
  room,
  adversary,
  index,
  autoFocus,
}: {
  room: Room;
  adversary: Adversary;
  index: number;
  autoFocus: boolean;
}) {
  const key = (field: string) => `adv:${adversary.id}:${field}`;
  const set = (field: keyof Omit<Adversary, 'id'>) => (value: string) =>
    updateAdversary(room.id, adversary.id, { [field]: value }, key(field));
  return (
    <div className="card adversary-card">
      <div className="row">
        <input
          className="adversary-name-input"
          value={adversary.name}
          placeholder="Name, e.g. Pulsing Sac"
          aria-label="Adversary name"
          autoFocus={autoFocus}
          onChange={(e) => set('name')(e.target.value)}
        />
        {room.adversaries.length > 1 && (
          <>
            <button className="icon" title="Move up" disabled={index === 0} onClick={() => moveAdversary(room.id, adversary.id, -1)}>
              ↑
            </button>
            <button
              className="icon"
              title="Move down"
              disabled={index === room.adversaries.length - 1}
              onClick={() => moveAdversary(room.id, adversary.id, 1)}
            >
              ↓
            </button>
          </>
        )}
        <button className="icon" title="Remove adversary" aria-label="Remove adversary" onClick={() => removeAdversary(room.id, adversary.id)}>
          ✕
        </button>
      </div>
      <label className="field">
        Stats
        <input
          value={adversary.stats}
          placeholder="STR 2, DEX 2, WIL 10, 2 hp. Does not attack normally."
          onChange={(e) => set('stats')(e.target.value)}
        />
      </label>
      <label className="field">
        Description
        <textarea
          rows={2}
          value={adversary.description}
          placeholder="Driven by desire to be left alone."
          onChange={(e) => set('description')(e.target.value)}
        />
      </label>
      <div className="field">
        Abilities
        <MarkdownField
          rows={3}
          value={adversary.abilities}
          placeholder={'**Psychic Scream:** All in the same room lose d6 WIL…'}
          onChange={set('abilities')}
        />
      </div>
    </div>
  );
}

function RoomPanel({ doc, room }: { doc: MapDoc; room: Room }) {
  const focusName = useStore((s) => s.focusName);
  const nameRef = useRef<HTMLInputElement>(null);
  // The adversary just added, so its name field gets focus.
  const [newAdversary, setNewAdversary] = useState<string | null>(null);
  const info = roomIndex(doc).get(room.id);
  const n = info?.number ?? 0;
  // Rooms can be renumbered within their level; numbers run on across levels.
  const first = info ? firstNumber(doc, info.level.id) : n;
  const last = info ? first + info.level.rooms.length - 1 : n;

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
        Adversaries
        {room.adversaries.map((a, i) => (
          <AdversaryEditor key={a.id} room={room} adversary={a} index={i} autoFocus={a.id === newAdversary} />
        ))}
        <div className="actions">
          <button onClick={() => setNewAdversary(addAdversary(room.id))}>+ Add adversary</button>
        </div>
        {room.adversaries.length === 0 && (
          <span className="muted small">Not drawn on the map. Printed as a stat block after the room in the key.</span>
        )}
      </div>
      <div className="field">
        Links
        <LinkList doc={doc} room={room} editable />
      </div>
      <div className="field">
        Link to another level
        <LevelLinkPicker doc={doc} room={room} />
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
  const changeLevel = useStore((s) => s.changeLevel);
  const edit = (fn: (c: Corridor) => void, key?: string) =>
    changeLevel(
      (l) => {
        const c = l.corridors.find((x) => x.id === corridor.id);
        if (c) fn(c);
      },
      { key },
    );
  const a = roomNumber(doc, corridor.from);
  const b = roomNumber(doc, corridor.to);
  const arrow = !corridor.oneWayTo ? '↔' : corridor.oneWayTo === corridor.to ? '→' : '←';
  return (
    <>
      <div className="panel-head">
        <h2>
          Corridor {a} {arrow} {b}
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
          onChange={(e) => setCorridorWidth(corridor.id, Number(e.target.value))}
        />
      </label>
      <p className="muted small">
        Drag the round handles to bend the corridor, and the diamonds to move where it starts in each room (it keeps
        its place when the room is resized). Double-click or Alt-click a bend to remove it, or a diamond to centre it.
      </p>
      <CorridorFeatures doc={doc} corridor={corridor} />
      <div className="actions">
        {corridor.waypoints.length > 0 && <button onClick={() => edit((c) => (c.waypoints = []))}>Straighten</button>}
        {(corridor.fromAnchor || corridor.toAnchor) && (
          <button onClick={() => edit((c) => ((c.fromAnchor = null), (c.toAnchor = null)))}>Centre ends</button>
        )}
        <button className="danger" onClick={deleteSelection}>
          Delete corridor
        </button>
      </div>
    </>
  );
}

/** Doors at either end, stairs and one-way passage: drawn on the map and listed in the key. */
function CorridorFeatures({ doc, corridor: c }: { doc: MapDoc; corridor: Corridor }) {
  const index = roomIndex(doc);
  const title = (id: string) => {
    const info = index.get(id);
    return info ? roomTitle(doc, info.room) : '?';
  };
  const a = roomNumber(doc, c.from);
  const b = roomNumber(doc, c.to);
  return (
    <section className="section corridor-features">
      <h3>Features</h3>
      {[c.from, c.to].map((end) => (
        <label key={end} className="check">
          <input type="checkbox" checked={c.doors.includes(end)} onChange={(e) => setCorridorDoor(c.id, end, e.target.checked)} />
          Door at {title(end)}
        </label>
      ))}
      <div className="feature-row">
        <label className="check">
          <input type="checkbox" checked={!!c.stairsTop} onChange={(e) => setCorridorStairs(c.id, e.target.checked ? c.to : null)} />
          Stairs
        </label>
        {c.stairsTop && (
          <select value={c.stairsTop} aria-label="Stairs direction" onChange={(e) => setCorridorStairs(c.id, e.target.value)}>
            <option value={c.to}>
              Up from {a} to {b}
            </option>
            <option value={c.from}>
              Down from {a} to {b}
            </option>
          </select>
        )}
      </div>
      <div className="feature-row">
        <label className="check">
          <input type="checkbox" checked={!!c.oneWayTo} onChange={(e) => setCorridorOneWay(c.id, e.target.checked ? c.to : null)} />
          One-way
        </label>
        {c.oneWayTo && (
          <select value={c.oneWayTo} aria-label="One-way direction" onChange={(e) => setCorridorOneWay(c.id, e.target.value)}>
            <option value={c.to}>
              Only {a} → {b}
            </option>
            <option value={c.from}>
              Only {b} → {a}
            </option>
          </select>
        )}
      </div>
      <p className="muted small">Doors sit where the corridor meets the room. Features are listed with the links in the key.</p>
    </section>
  );
}

function StampPanel({ stamp }: { stamp: Stamp }) {
  const changeLevel = useStore((s) => s.changeLevel);
  const stamps = useStore((s) => currentLevel(s).stamps);
  const { below, above } = stackNeighbours(stamps, stamp.id);
  const edit = (fn: (s: Stamp) => void, key?: string) =>
    changeLevel(
      (l) => {
        const s = l.stamps.find((x) => x.id === stamp.id);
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
      <div className="field">
        Order
        <div className="order-buttons">
          <button disabled={!below} title="Send to back (⇧⌘↓)" onClick={() => restackStamp(stamp.id, 'back')}>
            To back
          </button>
          <button disabled={!below} title="Send backward (⌘↓)" onClick={() => restackStamp(stamp.id, 'backward')}>
            Backward
          </button>
          <button disabled={!above} title="Bring forward (⌘↑)" onClick={() => restackStamp(stamp.id, 'forward')}>
            Forward
          </button>
          <button disabled={!above} title="Bring to front (⇧⌘↑)" onClick={() => restackStamp(stamp.id, 'front')}>
            To front
          </button>
        </div>
        <span className="muted small">
          {!below && !above
            ? "Doesn't overlap other objects."
            : !above
              ? 'On top of the objects it overlaps.'
              : !below
                ? 'Under the objects it overlaps.'
                : 'Between the objects it overlaps.'}
        </span>
      </div>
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
  const changeLevel = useStore((s) => s.changeLevel);
  const edit = (fn: (s: Scribble) => void, key?: string) =>
    changeLevel(
      (l) => {
        const s = l.scribbles.find((x) => x.id === scribble.id);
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

/** The current level's own background image. */
function BackgroundSection({ level }: { level: Level }) {
  const change = useStore((s) => s.changeLevel);
  const bg = level.background;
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
          <p className="muted small">
            A painting or texture to lay this level's rooms over. Each level has its own, printed with its map.
          </p>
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

/** Edits one random event table of the current level. */
function EventTableEditor({
  table,
  index,
  count,
  autoFocus,
}: {
  table: EventTable;
  index: number;
  count: number;
  autoFocus: boolean;
}) {
  const changeDie = (die: number) => {
    const dropped = table.entries.slice(die).filter((e) => e.trim()).length;
    if (dropped && !confirm(`A d${die} has ${die} rows, so ${dropped} filled row${dropped === 1 ? '' : 's'} will be removed. You can undo this.`)) {
      return;
    }
    setEventTableDie(table.id, die);
  };
  return (
    <div className="card event-card">
      <div className="row">
        <input
          className="card-title-input"
          value={table.title}
          placeholder="Random events"
          aria-label="Table title"
          autoFocus={autoFocus}
          onChange={(e) => updateEventTable(table.id, { title: e.target.value }, `evt:${table.id}:title`)}
        />
        {count > 1 && (
          <>
            <button className="icon" title="Move up" disabled={index === 0} onClick={() => moveEventTable(table.id, -1)}>
              ↑
            </button>
            <button className="icon" title="Move down" disabled={index === count - 1} onClick={() => moveEventTable(table.id, 1)}>
              ↓
            </button>
          </>
        )}
        <button className="icon" title="Remove table" aria-label="Remove table" onClick={() => removeEventTable(table.id)}>
          ✕
        </button>
      </div>
      <div className="row">
        <label className="field grow">
          When to roll
          <input
            value={table.trigger}
            placeholder="New room, loitering or noise"
            onChange={(e) => updateEventTable(table.id, { trigger: e.target.value }, `evt:${table.id}:trigger`)}
          />
        </label>
        <label className="field">
          Die
          <select value={table.die} aria-label="Die" onChange={(e) => changeDie(Number(e.target.value))}>
            {EVENT_DICE.map((d) => (
              <option key={d} value={d}>
                d{d}
              </option>
            ))}
          </select>
        </label>
      </div>
      <ol className="event-rows">
        {table.entries.map((entry, i) => (
          <li key={i}>
            <span className="event-num">{i + 1}</span>
            <input
              value={entry}
              aria-label={`Result ${i + 1}`}
              placeholder={i === 0 ? 'Encounter' : i === 1 ? 'Clue of nearby encounter' : ''}
              onChange={(e) => updateEventEntry(table.id, i, e.target.value, `evt:${table.id}:${i}`)}
            />
          </li>
        ))}
      </ol>
    </div>
  );
}

function EventTablesSection({ level }: { level: Level }) {
  // The table just added, so its title gets focus.
  const [added, setAdded] = useState<string | null>(null);
  return (
    <section className="section">
      <h3>Random events</h3>
      {level.eventTables.map((t, i) => (
        <EventTableEditor key={t.id} table={t} index={i} count={level.eventTables.length} autoFocus={t.id === added} />
      ))}
      <div className="actions">
        <button onClick={() => setAdded(addEventTable())}>+ Add event table</button>
      </div>
      {level.eventTables.length === 0 && (
        <p className="muted small">Roll tables for this level, e.g. what happens on a new room or noise. Printed at the start of the level's key.</p>
      )}
    </section>
  );
}

function LevelPanel({ doc, level }: { doc: MapDoc; level: Level }) {
  const index = doc.levels.findIndex((l) => l.id === level.id);
  const first = firstNumber(doc, level.id);
  const remove = () => {
    const rooms = level.rooms.length;
    const what = rooms ? ` and its ${rooms} room${rooms === 1 ? '' : 's'}` : '';
    if (confirm(`Delete ${levelLabel(doc, level)}${what}? You can undo this.`)) deleteLevel(level.id);
  };
  return (
    <>
      <div className="panel-head">
        <span className="room-badge">L{index + 1}</span>
        <h2>Level</h2>
        <div className="spacer" />
        <button title="Move this level up" disabled={index <= 0} onClick={() => moveLevel(level.id, -1)}>
          ↑
        </button>
        <button title="Move this level down" disabled={index >= doc.levels.length - 1} onClick={() => moveLevel(level.id, 1)}>
          ↓
        </button>
      </div>
      <label className="field">
        Name
        <input
          value={level.name}
          placeholder={`Level ${index + 1}`}
          onChange={(e) => updateLevel(level.id, { name: e.target.value }, `lname:${level.id}`)}
        />
      </label>
      <div className="field">
        Introduction
        <MarkdownField
          rows={4}
          value={level.intro}
          placeholder="Printed under the title on this level's map page."
          onChange={(v) => updateLevel(level.id, { intro: v }, `lintro:${level.id}`)}
        />
      </div>

      <EventTablesSection level={level} />

      <BackgroundSection level={level} />

      <section className="section">
        <h3>Rooms</h3>
        {level.rooms.length ? (
          <ol className="room-list">
            {level.rooms.map((r, i) => (
              <li key={r.id}>
                <button className="link" onClick={() => useStore.getState().select({ kind: 'room', id: r.id })}>
                  <span className="room-num">{first + i}</span> {r.name || <span className="muted">Unnamed</span>}
                  {r.adversaries.length > 0 && (
                    <span className="muted small">
                      {' '}
                      · {r.adversaries.length} {r.adversaries.length === 1 ? 'adversary' : 'adversaries'}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ol>
        ) : (
          <p className="muted small">No rooms yet. Draw one with the Rectangle (R) or Polygon (P) tool.</p>
        )}
      </section>

      {doc.levels.length > 1 && (
        <div className="actions">
          <button className="danger" onClick={remove}>
            Delete level
          </button>
        </div>
      )}

      <MapSettings doc={doc} />
    </>
  );
}

function MapSettings({ doc }: { doc: MapDoc }) {
  const change = useStore((s) => s.change);
  const s = doc.settings;
  return (
    <>
      <section className="section">
        <h3>Map style</h3>
        <div className="grid2">
          <label className="field">
            First room number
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
  const level = useStore(currentLevel);
  const sel = useStore((s) => s.selection);

  let body = <LevelPanel key={level.id} doc={doc} level={level} />;
  if (sel?.kind === 'room') {
    const room = level.rooms.find((r) => r.id === sel.id);
    if (room) body = <RoomPanel key={room.id} doc={doc} room={room} />;
  } else if (sel?.kind === 'corridor') {
    const c = level.corridors.find((x) => x.id === sel.id);
    if (c) body = <CorridorPanel doc={doc} corridor={c} />;
  } else if (sel?.kind === 'stamp') {
    const s = level.stamps.find((x) => x.id === sel.id);
    if (s) body = <StampPanel stamp={s} />;
  } else if (sel?.kind === 'scribble') {
    const s = level.scribbles.find((x) => x.id === sel.id);
    if (s) body = <ScribblePanel scribble={s} />;
  }

  return (
    <aside className="inspector">
      {sel && (
        <button className="back link" onClick={() => useStore.getState().select(null)}>
          ← {levelLabel(doc, level)} settings
        </button>
      )}
      {body}
    </aside>
  );
}
