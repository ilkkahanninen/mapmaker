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
import { Icon } from './Icon';
import { uploadBackground } from './uploadBackground';

/** A region still drawn by the old stylesheet, which the design system leaves alone. Gone by slice 4. */
function Old({ children }: { children: React.ReactNode }) {
  return (
    <div className="old-ui" data-ds-off="">
      {children}
    </div>
  );
}

/** The inspector's forms save as they change: Enter sends nothing. */
const preventSubmit = (e: React.FormEvent) => e.preventDefault();

/** The design system's slider: the native range, with its value in words beside it. */
function Slider({
  id,
  label,
  min,
  max,
  step,
  value,
  shown,
  onChange,
}: {
  id: string;
  label: string;
  min: number;
  max: number;
  step?: number;
  value: number;
  shown: string;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <div>
        <input type="range" id={id} min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
        <output htmlFor={id}>{shown}</output>
      </div>
    </div>
  );
}

/** A short choice: a radio group under its question. `row` puts the options on a line as chips. */
function Choices({
  name,
  legend,
  row,
  value,
  options,
  onChange,
}: {
  name: string;
  legend: string;
  row?: boolean;
  value: string;
  options: [string, string][];
  onChange: (v: string) => void;
}) {
  return (
    <fieldset className={row ? 'row' : undefined}>
      <legend>{legend}</legend>
      {options.map(([v, label]) => (
        <label key={v}>
          <input type="radio" name={name} value={v} checked={v === value} onChange={() => onChange(v)} />
          <span>{label}</span>
        </label>
      ))}
    </fieldset>
  );
}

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

function RoomPanel({ doc, room, back }: { doc: MapDoc; room: Room; back: React.ReactNode }) {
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
      <header>
        {back}
        <Old>
          <NumberBadge value={n} min={first} max={last} label="Room number" onCommit={(v) => setRoomNumber(room.id, v)} />
        </Old>
        <h2 id="inspector-title" tabIndex={-1}>
          Room
        </h2>
      </header>
      <InspectorTabs tabs={ROOM_TABS} active={tab} onChange={(t) => useStore.setState({ roomTab: t })} />
      <div role="tabpanel" id="inspector-panel" aria-labelledby={`inspector-tab-${tab}`}>
        <Old>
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
        </Old>
      </div>
    </>
  );
}

function CorridorPanel({ doc, corridor, back }: { doc: MapDoc; corridor: Corridor; back: React.ReactNode }) {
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
      <header>
        {back}
        <h2 id="inspector-title" tabIndex={-1}>
          Corridor {a} {arrow} {b}
        </h2>
      </header>
      <div>
        <form noValidate onSubmit={preventSubmit}>
          <div>
            <label htmlFor="corridor-label">Label</label>
            <small id="corridor-label-hint">Such as Crawlway or Secret passage</small>
            <input
              id="corridor-label"
              value={corridor.label}
              autoComplete="off"
              aria-describedby="corridor-label-hint"
              onChange={(e) => edit((c) => (c.label = e.target.value), `clabel:${corridor.id}`)}
            />
          </div>
          <Slider
            id="corridor-width"
            label="Width"
            min={4}
            max={80}
            value={corridor.width}
            shown={String(corridor.width)}
            onChange={(v) => setCorridorWidth(corridor.id, v)}
          />
          <CorridorFeatures doc={doc} corridor={corridor} />
        </form>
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
  const door = (end: string): DoorState => (c.lockedDoors.includes(end) ? 'locked' : c.doors.includes(end) ? 'door' : 'none');
  return (
    <>
      {[c.from, c.to].map((end) => (
        <Choices
          key={end}
          name={`door-${end}`}
          legend={`Door at ${title(end)}`}
          row
          value={door(end)}
          options={[
            ['none', 'No door'],
            ['door', 'Door'],
            ['locked', 'Locked door'],
          ]}
          onChange={(v) => setCorridorDoorState(c.id, end, v as DoorState)}
        />
      ))}
      <Choices
        name="stairs"
        legend="Stairs"
        value={c.stairsTop ?? ''}
        options={[
          ['', 'None'],
          [c.to, `Up from ${a} to ${b}`],
          [c.from, `Down from ${a} to ${b}`],
        ]}
        onChange={(v) => setCorridorStairs(c.id, v || null)}
      />
      <Choices
        name="passage"
        legend="Passage"
        row
        value={c.oneWayTo ?? ''}
        options={[
          ['', 'Both ways'],
          [c.to, `Only ${a} → ${b}`],
          [c.from, `Only ${b} → ${a}`],
        ]}
        onChange={(v) => setCorridorOneWay(c.id, v || null)}
      />
    </>
  );
}

function StampPanel({ stamp, back }: { stamp: Stamp; back: React.ReactNode }) {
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
      <header>
        {back}
        <h2 id="inspector-title" tabIndex={-1}>
          {STAMPS[stamp.kind].label}
        </h2>
      </header>
      <div>
        <form noValidate onSubmit={preventSubmit}>
          <div>
            <label htmlFor="stamp-kind">Object</label>
            <select id="stamp-kind" value={stamp.kind} onChange={(e) => edit((s) => (s.kind = e.target.value as StampKind))}>
              {STAMP_KINDS.map((k) => (
                <option key={k} value={k}>
                  {STAMPS[k].label}
                </option>
              ))}
            </select>
          </div>
          <Slider
            id="stamp-rotation"
            label="Rotation"
            min={-180}
            max={180}
            step={15}
            value={stamp.rotation}
            shown={`${Math.round(stamp.rotation)}°`}
            onChange={(v) => edit((s) => (s.rotation = v), `srot:${stamp.id}`)}
          />
          <Slider
            id="stamp-size"
            label="Size"
            min={0.25}
            max={6}
            step={0.05}
            value={stamp.scale}
            shown={`${stamp.scale.toFixed(2)}×`}
            onChange={(v) => edit((s) => (s.scale = v), `sscale:${stamp.id}`)}
          />
        </form>
      </div>
    </>
  );
}

function ScribblePanel({ scribble, back }: { scribble: Scribble; back: React.ReactNode }) {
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
      <header>
        {back}
        <h2 id="inspector-title" tabIndex={-1}>
          Scribble
        </h2>
      </header>
      <div>
        <form noValidate onSubmit={preventSubmit}>
          <div>
            <label htmlFor="scribble-colour">Colour</label>
            <input
              type="color"
              id="scribble-colour"
              value={scribble.color}
              onChange={(e) => edit((s) => (s.color = e.target.value), `scol:${scribble.id}`)}
            />
          </div>
          <Slider
            id="scribble-size"
            label="Thickness"
            min={1}
            max={24}
            step={0.5}
            value={scribble.size}
            shown={String(scribble.size)}
            onChange={(v) => edit((s) => (s.size = v), `ssize:${scribble.id}`)}
          />
        </form>
      </div>
    </>
  );
}

/** The current level's own background image. */
function BackgroundSection({ level }: { level: Level }) {
  const change = useStore((s) => s.changeLevel);
  const bg = level.background;

  const upload = async () => {
    const error = await uploadBackground();
    if (error) announce(error, { level: 'alert', tone: 'danger' });
  };

  if (!bg)
    return (
      <div>
        <button type="button" onClick={upload}>
          <Icon name="upload" />
          Upload image…
        </button>
      </div>
    );
  return (
    <form noValidate onSubmit={preventSubmit}>
      <a className="large" href={bg.dataUrl} data-ds-preview="">
        <img src={bg.dataUrl} alt="Preview of the background" />
      </a>
      <Slider
        id="background-opacity"
        label="Opacity"
        min={0.05}
        max={1}
        step={0.05}
        value={bg.opacity}
        shown={`${Math.round(bg.opacity * 100)}%`}
        onChange={(v) =>
          change(
            (d) => {
              if (d.background) d.background.opacity = v;
            },
            { key: 'bg-opacity' },
          )
        }
      />
      <Slider
        id="background-scale"
        label="Scale"
        min={-3}
        max={3}
        step={0.01}
        value={Math.log2(bg.scale)}
        shown={`${bg.scale.toFixed(2)}×`}
        onChange={(v) =>
          change(
            (d) => {
              if (d.background) d.background.scale = 2 ** v;
            },
            { key: 'bg-scale' },
          )
        }
      />
      <label>
        <input
          type="checkbox"
          checked={bg.locked}
          onChange={(e) =>
            change((d) => {
              if (d.background) d.background.locked = e.target.checked;
            })
          }
        />
        <span>
          Locked <small>The Image tool doesn’t move it</small>
        </span>
      </label>
    </form>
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

/** A row of tabs over the inspector's body. tabs.js moves along them with the arrow keys and presses them. */
function InspectorTabs<T extends string>({ tabs, active, onChange }: { tabs: { id: T; label: string }[]; active: T; onChange: (t: T) => void }) {
  return (
    <div role="tablist" aria-labelledby="inspector-title">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          id={`inspector-tab-${t.id}`}
          aria-selected={t.id === active}
          aria-controls="inspector-panel"
          tabIndex={t.id === active ? 0 : -1}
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
      <header>
        <Old>
          <NumberBadge
            prefix="L"
            value={index + 1}
            min={1}
            max={doc.levels.length}
            label="Level number"
            onCommit={(v) => setLevelNumber(level.id, v)}
          />
        </Old>
        <h2 id="inspector-title" tabIndex={-1}>
          Level
        </h2>
      </header>
      <InspectorTabs tabs={LEVEL_TABS} active={tab} onChange={(t) => useStore.setState({ levelTab: t })} />
      <div role="tabpanel" id="inspector-panel" aria-labelledby={`inspector-tab-${tab}`}>
        {tab === 'level' && (
          <Old>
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
          </Old>
        )}

        {tab === 'events' && (
          <Old>
            <EventTablesSection level={level} />
          </Old>
        )}

        {tab === 'background' && <BackgroundSection level={level} />}

        {tab === 'rooms' && (
          <Old>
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
          </Old>
        )}

        {tab === 'map' && <MapSettings doc={doc} />}
      </div>
    </>
  );
}

/** The map's number size: a number typed into a text box, checked by the design system's forms.js when the
    user leaves it. A value out of range stays in the box with its error until it is put right. */
function NumberSizeField({ value, onCommit }: { value: number; onCommit: (n: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const valid = (v: string) => /^[0-9]+$/.test(v) && Number(v) >= 8 && Number(v) <= 60;
  return (
    <div>
      <label htmlFor="number-size">Number size</label>
      <small id="number-size-hint">8 to 60</small>
      <input
        id="number-size"
        inputMode="numeric"
        size={2}
        autoComplete="off"
        pattern="[0-9]+"
        min={8}
        max={60}
        data-ds-validate=""
        data-ds-error-range="The number size is 8 to 60"
        data-ds-error="Enter the size as a whole number, such as 18"
        aria-describedby="number-size-hint"
        value={draft ?? String(value)}
        onChange={(e) => {
          const v = e.target.value;
          setDraft(v);
          if (valid(v)) onCommit(Number(v));
        }}
        onBlur={(e) => {
          if (valid(e.target.value) || e.target.value === '') setDraft(null);
        }}
      />
    </div>
  );
}

function MapSettings({ doc }: { doc: MapDoc }) {
  const change = useStore((s) => s.change);
  const s = doc.settings;
  return (
    <form noValidate onSubmit={preventSubmit}>
      <Choices
        name="start-number"
        legend="First room number"
        row
        value={String(s.startNumber)}
        options={[
          ['0', '0'],
          ['1', '1'],
        ]}
        onChange={(v) =>
          change((d) => {
            d.settings.startNumber = Number(v) as 0 | 1;
          })
        }
      />
      <NumberSizeField
        value={s.numberSize}
        onCommit={(n) =>
          change(
            (d) => {
              d.settings.numberSize = n;
            },
            { key: 'numsize' },
          )
        }
      />
      <div>
        <label htmlFor="paper-colour">Paper</label>
        <input
          type="color"
          id="paper-colour"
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
      </div>
      <div>
        <label htmlFor="ink-colour">Ink</label>
        <input
          type="color"
          id="ink-colour"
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
      </div>
      <Choices
        name="page-size"
        legend="Print page"
        row
        value={s.pageSize}
        options={[
          ['A4', 'A4'],
          ['Letter', 'Letter'],
        ]}
        onChange={(v) =>
          change((d) => {
            d.settings.pageSize = v as 'A4' | 'Letter';
          })
        }
      />
    </form>
  );
}

export function Inspector() {
  const doc = useStore((s) => s.doc);
  const level = useStore(currentLevel);
  const sel = useStore((s) => s.selection);

  // The way back to the level's own panel, first in the header as a list-detail's back button is. The focus
  // goes to the level panel's heading, since the button it was on is gone.
  const back = (
    <button
      type="button"
      onClick={() => {
        useStore.getState().select(null);
        requestAnimationFrame(() => document.getElementById('inspector-title')?.focus());
      }}
    >
      <Icon name="arrow-left" />
      {levelLabel(doc, level)}
    </button>
  );

  if (sel?.kind === 'room') {
    const room = level.rooms.find((r) => r.id === sel.id);
    if (room) return <RoomPanel key={room.id} doc={doc} room={room} back={back} />;
  } else if (sel?.kind === 'corridor') {
    const c = level.corridors.find((x) => x.id === sel.id);
    if (c) return <CorridorPanel doc={doc} corridor={c} back={back} />;
  } else if (sel?.kind === 'stamp') {
    const s = level.stamps.find((x) => x.id === sel.id);
    if (s) return <StampPanel stamp={s} back={back} />;
  } else if (sel?.kind === 'scribble') {
    const s = level.scribbles.find((x) => x.id === sel.id);
    if (s) return <ScribblePanel scribble={s} back={back} />;
  }
  return <LevelPanel key={level.id} doc={doc} level={level} />;
}
