import { formatShortcut } from '@ds/components/keys.js';
import { announce } from '@ds/components/status.js';
import { useEffect, useRef, useState } from 'react';
import { BOLT_SVG, toggleBoltEdit } from '../model/bolt';
import { mentionAt, refsFromDisplay, refsToDisplay, roomSuggestions } from '../model/roomRefs';
import { caretCoords } from './caret';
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
import { STAMPS } from '../stamps/library';
import {
  addAdversary,
  addEventTable,
  addLevelLink,
  goToRoom,
  moveAdversary,
  moveEventTable,
  removeAdversary,
  removeEventTable,
  removeLevelLink,
  setCorridorDoorState,
  type DoorState,
  setCorridorOneWay,
  setCorridorStairs,
  setCorridorWidth,
  setEventTableDie,
  setLevelNumber,
  setRoomNumber,
  updateAdversary,
  updateEventEntry,
  updateEventTable,
  updateLevel,
  updateLevelLink,
  updateRoom,
} from '../store/actions';
import { currentLevel, useStore, type LevelTab, type RoomTab } from '../store/store';
import { Markdown } from './Markdown';
import { uploadBackground } from './uploadBackground';

function MarkdownField({
  value,
  onChange,
  placeholder,
  rows = 10,
  bolt = false,
  mentionsFrom,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  rows?: number;
  /** Offer the lightning-bolt bullet (a room's first impression). */
  bolt?: boolean;
  /** Allow mentions of other rooms (`[[12]]`) in this room's text. */
  mentionsFrom?: string;
}) {
  const [preview, setPreview] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  const doc = useStore((s) => s.doc);
  const mentions = mentionsFrom !== undefined;
  // Mentions are stored by room id and shown by number.
  const shown = mentions ? refsToDisplay(value, doc) : value;
  const change = (text: string) => onChange(mentions ? refsFromDisplay(text, useStore.getState().doc) : text);

  // An unfinished `[[` before the caret offers rooms to mention.
  const [mention, setMention] = useState<{ start: number; query: string; at: { left: number; top: number } } | null>(null);
  const [dismissed, setDismissed] = useState<number | null>(null);
  const [active, setActive] = useState(0);
  const open = mentions && mention && mention.start !== dismissed ? mention : null;
  const suggestions = open ? roomSuggestions(doc, open.query, mentionsFrom) : [];
  const track = (ta: HTMLTextAreaElement) => {
    if (!mentions) return;
    const m = ta.selectionStart === ta.selectionEnd ? mentionAt(ta.value, ta.selectionStart) : null;
    if (m?.start === mention?.start && m?.query === mention?.query) return;
    setActive(0);
    if (!m) return setMention(null);
    // The list opens under the line being typed, starting at the [[.
    const c = caretCoords(ta, m.start);
    setMention({ ...m, at: { left: Math.max(0, Math.min(c.left, ta.clientWidth - 200)), top: Math.min(c.top + c.height, ta.clientHeight) + 2 } });
  };
  const pick = (number: number) => {
    const ta = ref.current;
    if (!ta || !open) return;
    const text = `[[${number}]]`;
    ta.focus();
    ta.setSelectionRange(open.start, ta.selectionStart);
    if (!document.execCommand('insertText', false, text)) {
      ta.setRangeText(text, open.start, ta.selectionEnd, 'end');
      change(ta.value);
    }
    setMention(null);
  };
  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (!open || !suggestions.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((a) => (a + step + suggestions.length) % suggestions.length);
    } else if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault();
      pick(suggestions[Math.min(active, suggestions.length - 1)].number);
    } else if (e.key === 'Escape') {
      // Close the list, not the field.
      e.preventDefault();
      e.stopPropagation();
      setDismissed(open.start);
    }
  };

  // Edit through the browser so the textarea's own undo covers it.
  const toggleBolt = () => {
    const ta = ref.current;
    if (!ta) return;
    const e = toggleBoltEdit(ta.value, ta.selectionStart);
    ta.focus();
    ta.setSelectionRange(e.from, e.to);
    const done = e.insert ? document.execCommand('insertText', false, e.insert) : document.execCommand('delete');
    if (!done) {
      ta.setRangeText(e.insert, e.from, e.to, 'end');
      onChange(ta.value);
    }
    ta.setSelectionRange(e.caret, e.caret);
  };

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
        {bolt && !preview && (
          <button
            className="bolt-button"
            title="Lightning bullet"
            aria-label="Lightning bullet"
            onMouseDown={(e) => e.preventDefault()}
            onClick={toggleBolt}
            dangerouslySetInnerHTML={{ __html: BOLT_SVG }}
          />
        )}
      </div>
      {preview ? (
        <div
          className="md-preview"
          onClick={(e) => {
            const id = ((e.target as Element).closest('.room-ref[data-room]') as HTMLElement | null)?.dataset.room;
            if (id) goToRoom(id);
          }}
        >
          {value.trim() ? <Markdown source={value} doc={mentions ? doc : undefined} /> : <p className="muted">Nothing yet.</p>}
        </div>
      ) : (
        <div className="md-input">
          <textarea
            ref={ref}
            rows={rows}
            value={shown}
            placeholder={placeholder}
            aria-autocomplete={mentions ? 'list' : undefined}
            aria-expanded={mentions ? suggestions.length > 0 : undefined}
            onChange={(e) => {
              change(e.target.value);
              track(e.target);
            }}
            onSelect={(e) => track(e.currentTarget)}
            onKeyDown={onKeyDown}
            onBlur={() => setMention(null)}
          />
          {suggestions.length > 0 && (
            <ul className="mention-list" role="listbox" aria-label="Rooms" style={{ left: open!.at.left, top: open!.at.top }}>
              {suggestions.map((s, i) => (
                <li
                  key={s.id}
                  role="option"
                  aria-selected={i === active}
                  className={i === active ? 'active' : undefined}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => pick(s.number)}
                >
                  {s.title}
                </li>
              ))}
            </ul>
          )}
        </div>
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
  focusLink,
}: {
  doc: MapDoc;
  room: Room;
  editable?: boolean;
  hideEmpty?: boolean;
  /** A level link whose label field gets focus (one just added). */
  focusLink?: string | null;
}) {
  const links = roomLinks(doc, room.id);
  if (!links.length) {
    return hideEmpty ? null : (
      <p className="muted small">None</p>
    );
  }
  return (
    <ul className="links">
      {links.map((l) => {
        const levelName = l.kind === 'level' ? levelLabel(doc, l.level) : '';
        const via = [levelName, l.label, ...l.features].filter(Boolean).join(', ');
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
                    autoFocus={l.id === focusLink}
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
function LevelLinkPicker({ doc, room, onAdd }: { doc: MapDoc; room: Room; onAdd: (linkId: string) => void }) {
  const own = roomIndex(doc).get(room.id)?.level.id;
  const others = doc.levels.filter((l) => l.id !== own);
  if (!others.length) {
    return null;
  }
  const linked = new Set(
    roomLinks(doc, room.id)
      .filter((l) => l.kind === 'level')
      .map((l) => l.room.id),
  );
  return (
    <select
      className="level-link-picker"
      value=""
      aria-label="Link to a room on another level"
      onChange={(e) => {
        const id = e.target.value && addLevelLink(room.id, e.target.value);
        if (id) onAdd(id);
      }}
    >
      <option value="">+ Link to another level…</option>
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

/**
 * The panel's number shown as a badge that can be edited in place: type a number, or step it
 * with the arrow keys. A number out of range is ignored until it's corrected.
 */
function NumberBadge({
  value,
  min,
  max,
  prefix,
  label,
  onCommit,
}: {
  value: number;
  min: number;
  max: number;
  prefix?: string;
  label: string;
  onCommit: (n: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? String(value);
  const fixed = min === max;
  return (
    <label className={`num-badge${fixed ? ' fixed' : ''}`}>
      {prefix && <span aria-hidden="true">{prefix}</span>}
      <input
        type="number"
        aria-label={label}
        min={min}
        max={max}
        value={shown}
        readOnly={fixed}
        style={{ width: `${Math.max(1, shown.length, String(max).length)}ch` }}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => {
          const v = e.target.value;
          setDraft(v);
          const n = Number(v);
          if (v !== '' && Number.isInteger(n) && n >= min && n <= max) onCommit(n);
        }}
        onBlur={() => setDraft(null)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur();
        }}
      />
    </label>
  );
}

const ROOM_TABS: { id: RoomTab; label: string }[] = [
  { id: 'details', label: 'Details' },
  { id: 'adversaries', label: 'Adversaries' },
  { id: 'links', label: 'Links' },
];

function RoomPanel({ doc, room }: { doc: MapDoc; room: Room }) {
  const focusName = useStore((s) => s.focusName);
  const tab = useStore((s) => s.roomTab);
  const nameRef = useRef<HTMLInputElement>(null);
  // The adversary just added, so its name field gets focus.
  const [newAdversary, setNewAdversary] = useState<string | null>(null);
  // The level link just added, so its label field gets focus.
  const [newLink, setNewLink] = useState<string | null>(null);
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
        <NumberBadge value={n} min={first} max={last} label="Room number" onCommit={(v) => setRoomNumber(room.id, v)} />
        <h2>Room</h2>
      </div>
      <Tabs tabs={ROOM_TABS} active={tab} onChange={(t) => useStore.setState({ roomTab: t })} />

      {tab === 'details' && (
        <div className="tab-body">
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
              bolt
              mentionsFrom={room.id}
              value={room.description}
              placeholder={'- ⚡ Cold air and the smell of salt\n- **Dark cave** (echo sounds)\n- A crawlway leads north'}
              onChange={(v) => updateRoom(room.id, { description: v }, `desc:${room.id}`)}
            />
          </div>
        </div>
      )}

      {tab === 'adversaries' && (
        <div className="tab-body">
          {room.adversaries.map((a, i) => (
            <AdversaryEditor key={a.id} room={room} adversary={a} index={i} autoFocus={a.id === newAdversary} />
          ))}
          <div className="actions">
            <button onClick={() => setNewAdversary(addAdversary(room.id))}>+ Add adversary</button>
          </div>
        </div>
      )}

      {tab === 'links' && (
        <div className="tab-body">
          <LinkList doc={doc} room={room} editable focusLink={newLink} />
          {doc.levels.length > 1 && <LevelLinkPicker doc={doc} room={room} onAdd={setNewLink} />}
        </div>
      )}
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
      <CorridorFeatures doc={doc} corridor={corridor} />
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
        <label key={end} className="feature-row">
          <span className="feature-name">{title(end)}</span>
          <select
            value={c.lockedDoors.includes(end) ? 'locked' : c.doors.includes(end) ? 'door' : 'none'}
            aria-label={`Door at ${title(end)}`}
            onChange={(e) => setCorridorDoorState(c.id, end, e.target.value as DoorState)}
          >
            <option value="none">No door</option>
            <option value="door">Door</option>
            <option value="locked">Locked door</option>
          </select>
        </label>
      ))}
      <label className="feature-row">
        <span className="feature-name">Stairs</span>
        <select value={c.stairsTop ?? ''} aria-label="Stairs" onChange={(e) => setCorridorStairs(c.id, e.target.value || null)}>
          <option value="">None</option>
          <option value={c.to}>
            Up from {a} to {b}
          </option>
          <option value={c.from}>
            Down from {a} to {b}
          </option>
        </select>
      </label>
      <label className="feature-row">
        <span className="feature-name">Passage</span>
        <select value={c.oneWayTo ?? ''} aria-label="Passage" onChange={(e) => setCorridorOneWay(c.id, e.target.value || null)}>
          <option value="">Both ways</option>
          <option value={c.to}>
            Only {a} → {b}
          </option>
          <option value={c.from}>
            Only {b} → {a}
          </option>
        </select>
      </label>
    </section>
  );
}

function StampPanel({ stamp }: { stamp: Stamp }) {
  const changeLevel = useStore((s) => s.changeLevel);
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
        <select
          className="head-select"
          value={stamp.kind}
          aria-label="Object"
          onChange={(e) => edit((s) => (s.kind = e.target.value as StampKind))}
        >
          {STAMP_KINDS.map((k) => (
            <option key={k} value={k}>
              {STAMPS[k].label}
            </option>
          ))}
        </select>
      </div>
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
    </>
  );
}

/** The current level's own background image. */
function BackgroundSection({ level }: { level: Level }) {
  const change = useStore((s) => s.changeLevel);
  const bg = level.background;
  const [error, setError] = useState<string | null>(null);

  const upload = async () => setError(await uploadBackground());

  return (
    <div className="tab-body">
      {!bg ? (
        <>
          <button onClick={upload}>Upload image…</button>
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
        </>
      )}
      {error && <p className="error small">{error}</p>}
    </div>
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
    setEventTableDie(table.id, die);
    // Undo brings the rows back, so the change is made at once and the status line says so (owner, 2026-12-20).
    if (dropped) {
      const rows = dropped === 1 ? '1 filled row was' : `${dropped} filled rows were`;
      announce(`A d${die} has ${die} rows, so ${rows} removed. Undo (${formatShortcut('Mod+Z')}) brings ${dropped === 1 ? 'it' : 'them'} back.`, { tone: 'info' });
    }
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
    <div className="tab-body">
      {level.eventTables.map((t, i) => (
        <EventTableEditor key={t.id} table={t} index={i} count={level.eventTables.length} autoFocus={t.id === added} />
      ))}
      <div className="actions">
        <button onClick={() => setAdded(addEventTable())}>+ Add event table</button>
      </div>
    </div>
  );
}

const LEVEL_TABS: { id: LevelTab; label: string }[] = [
  { id: 'level', label: 'Details' },
  { id: 'rooms', label: 'Rooms' },
  { id: 'events', label: 'Events' },
  { id: 'background', label: 'Background' },
  { id: 'map', label: 'Map' },
];

/** A row of tabs; arrow keys move between them. */
function Tabs<T extends string>({ tabs, active, onChange }: { tabs: { id: T; label: string }[]; active: T; onChange: (t: T) => void }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const i = tabs.findIndex((t) => t.id === active);
    const j = (i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
    onChange(tabs[j].id);
    refs.current[j]?.focus();
  };
  return (
    <div className="tabs-bar" role="tablist" onKeyDown={onKeyDown}>
      {tabs.map((t, i) => (
        <button
          key={t.id}
          ref={(el) => {
            refs.current[i] = el;
          }}
          role="tab"
          aria-selected={t.id === active}
          tabIndex={t.id === active ? 0 : -1}
          className={t.id === active ? 'active' : ''}
          onClick={() => onChange(t.id)}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

function LevelPanel({ doc, level }: { doc: MapDoc; level: Level }) {
  const tab = useStore((s) => s.levelTab);
  const index = doc.levels.findIndex((l) => l.id === level.id);
  const first = firstNumber(doc, level.id);
  return (
    <>
      <div className="panel-head">
        <NumberBadge
          prefix="L"
          value={index + 1}
          min={1}
          max={doc.levels.length}
          label="Level number"
          onCommit={(v) => setLevelNumber(level.id, v)}
        />
        <h2>Level</h2>
      </div>
      <Tabs
        tabs={LEVEL_TABS}
        active={tab}
        onChange={(t) => useStore.setState({ levelTab: t })}
      />

      {tab === 'level' && (
        <div className="tab-body">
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
              onChange={(v) => updateLevel(level.id, { intro: v }, `lintro:${level.id}`)}
            />
          </div>
        </div>
      )}

      {tab === 'events' && <EventTablesSection level={level} />}

      {tab === 'background' && <BackgroundSection level={level} />}

      {tab === 'rooms' && (
        <div className="tab-body">
          {level.rooms.length ? (
            <ol className="room-list">
              {level.rooms.map((r, i) => (
                <li key={r.id}>
                  <button className="link" onClick={() => useStore.getState().select({ kind: 'room', id: r.id })}>
                    <span className="room-num">{first + i}</span>
                    <span className="room-name">{r.name || <span className="muted">Unnamed</span>}</span>
                    {r.adversaries.length > 0 && (
                      <span className="room-meta">
                        {r.adversaries.length} {r.adversaries.length === 1 ? 'adversary' : 'adversaries'}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ol>
          ) : (
            <p className="muted small">None</p>
          )}
        </div>
      )}

      {tab === 'map' && <MapSettings doc={doc} />}
    </>
  );
}

function MapSettings({ doc }: { doc: MapDoc }) {
  const change = useStore((s) => s.change);
  const s = doc.settings;
  return (
    <div className="tab-body">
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
    </div>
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
    <div className="inspector">
      {sel && (
        <button className="back link" onClick={() => useStore.getState().select(null)}>
          ← {levelLabel(doc, level)} settings
        </button>
      )}
      {body}
    </div>
  );
}
