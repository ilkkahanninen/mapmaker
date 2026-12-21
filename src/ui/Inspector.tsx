import { formatShortcut } from '@ds/components/keys.js';
import { clearError, showError } from '@ds/components/forms.js';
import { announce } from '@ds/components/status.js';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { toggleBoltEdit } from '../model/bolt';
import { refsFromDisplay, refsToDisplay, refsToMarkdown } from '../model/roomRefs';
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
import { currentLevel, useStore, type LevelTab, type RoomTab, type Tool } from '../store/store';
import { Icon, iconHref } from './Icon';
import { renderMarkdown } from './Markdown';
import { toolName } from './Toolbar';
import { uploadBackground } from './uploadBackground';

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

/** The ⚡ items' bullet in the editor: the design system's bolt, in place of the bullet. */
const BOLT_BULLET = `<svg class="icon bullet" aria-hidden="true"><use href="${iconHref('bolt-filled')}"/></svg>`;

/**
 * Long text as the design system's edit in place: the text shows formatted, with mentions as links to their
 * rooms, and a press on it or on Edit opens its box. inplace.js keeps which of the two shows, in their hidden
 * attributes, so React sets those once, when the field appears, and never again.
 */
function InPlaceText({
  id,
  label,
  hint,
  value,
  onChange,
  bolt = false,
  mentionsFrom,
}: {
  id: string;
  label: string;
  hint?: string;
  value: string;
  onChange: (v: string) => void;
  /** Offer the lightning-bolt bullet (a room's first impression). */
  bolt?: boolean;
  /** Allow mentions of other rooms (`[[12]]`) in this room's text. */
  mentionsFrom?: string;
}) {
  const doc = useStore((s) => s.doc);
  const mentions = mentionsFrom !== undefined;
  // Mentions are stored by room id and shown by number while the text is edited.
  const shown = mentions ? refsToDisplay(value, doc) : value;
  const change = (text: string) => onChange(mentions ? refsFromDisplay(text, useStore.getState().doc) : text);
  const html = useMemo(() => renderMarkdown(mentions ? refsToMarkdown(value, doc, true) : value, false, BOLT_BULLET), [value, doc, mentions]);
  const view = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const edit = useRef<HTMLButtonElement>(null);
  // While the focus is in the field, its own buttons show beside it.
  const [editing, setEditing] = useState(false);

  useLayoutEffect(() => {
    const empty = !field.current!.value.trim();
    field.current!.hidden = !empty;
    view.current!.hidden = empty;
    edit.current!.hidden = empty;
  }, []);

  // Edit through the browser, so the text box's own undo covers it.
  const toggleBolt = () => {
    const ta = field.current;
    if (!ta) return;
    const e = toggleBoltEdit(ta.value, ta.selectionStart);
    ta.focus();
    ta.setSelectionRange(e.from, e.to);
    const done = e.insert ? document.execCommand('insertText', false, e.insert) : document.execCommand('delete');
    if (!done) {
      ta.setRangeText(e.insert, e.from, e.to, 'end');
      change(ta.value);
    }
    ta.setSelectionRange(e.caret, e.caret);
  };

  return (
    <div
      data-ds-inplace=""
      onFocus={() => setEditing(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setEditing(false);
      }}
    >
      <label htmlFor={id}>{label}</label>
      {hint && <small id={`${id}-hint`}>{hint}</small>}
      <div
        className="prose"
        data-ds-inplace-view=""
        ref={view}
        dangerouslySetInnerHTML={{ __html: html }}
        onClick={(e) => {
          const ref = (e.target as Element).closest<HTMLElement>('a.room-ref[data-room]');
          if (!ref) return;
          e.preventDefault();
          goToRoom(ref.dataset.room!);
        }}
      />
      <textarea
        id={id}
        ref={field}
        value={shown}
        aria-describedby={hint ? `${id}-hint` : undefined}
        data-ds-complete={mentions ? '[[' : undefined}
        data-ds-complete-list={mentions ? `${id}-rooms` : undefined}
        data-ds-complete-label={mentions ? 'Rooms' : undefined}
        onChange={(e) => change(e.target.value)}
      />
      <div>
        <button type="button" ref={edit} data-ds-inplace-edit="">
          Edit<span className="visually-hidden"> {label.toLowerCase()}</span>
        </button>
        {/* Hidden, not taken out, while the text isn't edited: inplace.js finds the field from the button the
            focus leaves, and a button React has already taken out of the page belongs to no field. */}
        {bolt && (
          <button type="button" hidden={!editing} onMouseDown={(e) => e.preventDefault()} onClick={toggleBolt}>
            <Icon name="bolt" />
            Lightning bullet
          </button>
        )}
      </div>
      {mentions && <RoomChoices id={`${id}-rooms`} doc={doc} exclude={mentionsFrom} />}
    </div>
  );
}

/** The rooms a mention may name, for the design system's completion: every room but this one, by number. */
function RoomChoices({ id, doc, exclude }: { id: string; doc: MapDoc; exclude: string }) {
  const rooms = [...roomIndex(doc).values()].filter((i) => i.room.id !== exclude).sort((a, b) => a.number - b.number);
  return (
    <div id={id} hidden>
      {rooms.map(({ room, number }) => (
        <span key={room.id} data-ds-insert={`[[${number}]]`}>
          {roomTitle(doc, room)}
        </span>
      ))}
    </div>
  );
}

/**
 * A whole number typed into a text box, checked by the design system's forms.js when the user leaves it. A
 * number in range is saved as it is typed. One out of range stays in the box with its error until it is put
 * right, and the map keeps the last good one. With nothing else to choose it can't be changed.
 */
function NumberField({
  id,
  label,
  hint,
  error,
  min,
  max,
  value,
  onCommit,
}: {
  id: string;
  label: string;
  hint: string;
  error: string;
  min: number;
  max: number;
  value: number;
  onCommit: (n: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const valid = (v: string) => /^[0-9]+$/.test(v) && Number(v) >= min && Number(v) <= max;
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <small id={`${id}-hint`}>{hint}</small>
      <input
        id={id}
        inputMode="numeric"
        size={String(max).length <= 2 ? 2 : 3}
        autoComplete="off"
        readOnly={min === max}
        pattern="[0-9]+"
        min={min}
        max={max}
        data-ds-validate=""
        data-ds-error-range={error}
        data-ds-error="Enter a whole number"
        aria-describedby={`${id}-hint`}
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

const ROOM_TABS: { id: RoomTab; label: string }[] = [
  { id: 'details', label: 'Details' },
  { id: 'adversaries', label: 'Adversaries' },
  { id: 'links', label: 'Links' },
];

function RoomPanel({ doc, room, back }: { doc: MapDoc; room: Room; back: React.ReactNode }) {
  const focusName = useStore((s) => s.focusName);
  const tab = useStore((s) => s.roomTab);
  const nameRef = useRef<HTMLInputElement>(null);
  // The adversary just added, so its name gets focus.
  const [newAdversary, setNewAdversary] = useState<string | null>(null);
  // The level link just added, so its label gets focus.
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
        <h2 id="inspector-title" tabIndex={-1}>
          Room {n}
        </h2>
      </header>
      <InspectorTabs tabs={ROOM_TABS} active={tab} onChange={(t) => useStore.setState({ roomTab: t })} />
      <div role="tabpanel" id="inspector-panel" aria-labelledby={`inspector-tab-${tab}`}>
        {tab === 'details' && (
          <form noValidate onSubmit={preventSubmit}>
            <div>
              <label htmlFor="room-name">Name</label>
              <input
                id="room-name"
                ref={nameRef}
                className="full"
                value={room.name}
                autoComplete="off"
                onChange={(e) => updateRoom(room.id, { name: e.target.value }, `name:${room.id}`)}
              />
            </div>
            <NumberField
              id="room-number"
              label="Number"
              hint={first === last ? 'The only room on its level' : `${first} to ${last}, on this level. The rooms between move to make room.`}
              error={`A room on this level is numbered ${first} to ${last}`}
              min={first}
              max={last}
              value={n}
              onCommit={(v) => setRoomNumber(room.id, v)}
            />
            <InPlaceText
              key={room.id}
              id="room-description"
              label="Description"
              hint="Markdown. Type [[ to name another room. A lightning bullet marks what the players notice first."
              bolt
              mentionsFrom={room.id}
              value={room.description}
              onChange={(v) => updateRoom(room.id, { description: v }, `desc:${room.id}`)}
            />
          </form>
        )}

        {tab === 'adversaries' && (
          <>
            {room.adversaries.map((a, i) => (
              <AdversaryPanel key={a.id} room={room} adversary={a} index={i} autoFocus={a.id === newAdversary} />
            ))}
            {!room.adversaries.length && (
              <div className="empty">
                <p>No adversaries in this room</p>
              </div>
            )}
            <div>
              <button type="button" onClick={() => setNewAdversary(addAdversary(room.id))}>
                <Icon name="plus" />
                Add adversary
              </button>
            </div>
          </>
        )}

        {tab === 'links' && <RoomLinks doc={doc} room={room} focusLink={newLink} onAdd={setNewLink} />}
      </div>
    </>
  );
}

/** Move up, Move down and Remove, at the end of a panel of a list the user orders. */
function OrderButtons({ index, count, what, onMove, onRemove }: { index: number; count: number; what: string; onMove: (delta: number) => void; onRemove: () => void }) {
  return (
    <div>
      {index > 0 && (
        <button type="button" onClick={() => onMove(-1)}>
          <Icon name="arrow-up" />
          Move up<span className="visually-hidden"> {what}</span>
        </button>
      )}
      {index < count - 1 && (
        <button type="button" onClick={() => onMove(1)}>
          <Icon name="arrow-down" />
          Move down<span className="visually-hidden"> {what}</span>
        </button>
      )}
      <button type="button" onClick={onRemove}>
        <Icon name="trash" />
        Remove<span className="visually-hidden"> {what}</span>
      </button>
    </div>
  );
}

/** One adversary of a room, as a panel. They are not drawn on the map; the key prints them as stat blocks. */
function AdversaryPanel({ room, adversary, index, autoFocus }: { room: Room; adversary: Adversary; index: number; autoFocus: boolean }) {
  const key = (field: string) => `adv:${adversary.id}:${field}`;
  const set = (field: keyof Omit<Adversary, 'id'>) => (value: string) => updateAdversary(room.id, adversary.id, { [field]: value }, key(field));
  const id = `adversary-${adversary.id}`;
  const name = adversary.name.trim() || 'Unnamed adversary';
  return (
    <section aria-labelledby={`${id}-name`}>
      <h3 id={`${id}-name`}>
        <input value={adversary.name} placeholder="Unnamed adversary" aria-label="Adversary name" autoComplete="off" autoFocus={autoFocus} onChange={(e) => set('name')(e.target.value)} />
      </h3>
      <div>
        <form noValidate onSubmit={preventSubmit}>
          <div>
            <label htmlFor={`${id}-stats`}>Stats</label>
            <small id={`${id}-stats-hint`}>Such as STR 10, DEX 12, WIL 8, 4 hp</small>
            <input id={`${id}-stats`} className="full" value={adversary.stats} autoComplete="off" aria-describedby={`${id}-stats-hint`} onChange={(e) => set('stats')(e.target.value)} />
          </div>
          <div>
            <label htmlFor={`${id}-description`}>Description</label>
            <textarea id={`${id}-description`} className="full" value={adversary.description} onChange={(e) => set('description')(e.target.value)} />
          </div>
          <InPlaceText id={`${id}-abilities`} label="Abilities" value={adversary.abilities} onChange={set('abilities')} />
          <OrderButtons
            index={index}
            count={room.adversaries.length}
            what={name}
            onMove={(d) => moveAdversary(room.id, adversary.id, d)}
            onRemove={() => removeAdversary(room.id, adversary.id)}
          />
        </form>
      </div>
    </section>
  );
}

/** A room's links: corridors on its level, and links to rooms on other levels, which have a label of their own. */
function RoomLinks({ doc, room, focusLink, onAdd }: { doc: MapDoc; room: Room; focusLink: string | null; onAdd: (id: string) => void }) {
  const links = roomLinks(doc, room.id);
  const here = links.filter((l) => l.kind === 'corridor');
  const away = links.filter((l) => l.kind === 'level');
  return (
    <>
      <section aria-labelledby="links-here">
        <h3 id="links-here">On this level</h3>
        <div>
          {here.length ? (
            <ul className="list">
              {here.map((l) => {
                const via = [l.label, ...l.features].filter(Boolean).join(', ');
                return (
                  <li key={l.id}>
                    <button type="button" onClick={() => goToRoom(l.room.id)}>
                      <span>
                        {displayArrow(l.arrow)} {roomTitle(doc, l.room)}
                      </span>
                      {via && <small>{via}</small>}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="empty">
              <p>No corridors from this room</p>
            </div>
          )}
        </div>
      </section>
      {doc.levels.length > 1 && (
        <section aria-labelledby="links-away">
          <h3 id="links-away">To other levels</h3>
          <div>
            {away.length > 0 && (
              <table>
                <thead>
                  <tr>
                    <th scope="col">Room</th>
                    <th scope="col">Label</th>
                    <th scope="col">
                      <span className="visually-hidden">Remove</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {away.map((l) => (
                    <tr key={l.id}>
                      <th scope="row">
                        <a
                          href="#map-pane"
                          onClick={(e) => {
                            e.preventDefault();
                            goToRoom(l.room.id);
                          }}
                        >
                          {displayArrow(l.arrow)} {roomTitle(doc, l.room)}
                        </a>{' '}
                        <small>{l.level ? levelLabel(doc, l.level) : ''}</small>
                      </th>
                      <td>
                        <input
                          value={l.label}
                          aria-label={`Label of the link to ${roomTitle(doc, l.room)}`}
                          autoComplete="off"
                          autoFocus={l.id === focusLink}
                          onChange={(e) => updateLevelLink(l.id, e.target.value)}
                        />
                      </td>
                      <td>
                        <button type="button" aria-label={`Remove the link to ${roomTitle(doc, l.room)}`} data-ds-tooltip="Remove link" onClick={() => removeLevelLink(l.id)}>
                          <Icon name="trash" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <LevelLinkPicker doc={doc} room={room} linked={new Set(away.map((l) => l.room.id))} onAdd={onAdd} />
          </div>
        </section>
      )}
    </>
  );
}

/** Pick a room on another level to link to (stairs, chutes, ladders…): the design system's combobox. */
function LevelLinkPicker({ doc, room, linked, onAdd }: { doc: MapDoc; room: Room; linked: Set<string>; onAdd: (linkId: string) => void }) {
  const [chosen, setChosen] = useState('');
  const own = roomIndex(doc).get(room.id)?.level.id;
  const choices = [...roomIndex(doc).values()].filter((i) => i.level.id !== own && !linked.has(i.room.id)).sort((a, b) => a.number - b.number);
  if (!choices.length) return null;
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        // The box the user sees: the combobox gives its text box the select's id.
        if (!chosen) return void showError(document.getElementById('level-link-room')!, 'Choose a room to link to');
        const id = addLevelLink(room.id, chosen);
        if (id) {
          setChosen('');
          onAdd(id);
        }
      }}
    >
      <div>
        <label htmlFor="level-link-room">Link to a room on another level</label>
        <div>
          <select id="level-link-room" className="full" data-ds-combobox="" value={chosen} onChange={(e) => {
              setChosen(e.target.value);
              if (e.target.value) clearError(document.getElementById('level-link-room')!);
            }}>
            <option value=""></option>
            {choices.map(({ room: r, level }) => (
              <option key={r.id} value={r.id}>
                {roomTitle(doc, r)}, {levelLabel(doc, level)}
              </option>
            ))}
          </select>
          <button type="submit">Add link</button>
        </div>
      </div>
    </form>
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

/** Changes one object on the current level. */
const editStamp = (id: string, fn: (s: Stamp) => void, key?: string) =>
  useStore.getState().changeLevel(
    (l) => {
      const s = l.stamps.find((x) => x.id === id);
      if (s) fn(s);
    },
    { key },
  );

/** How an object lies on the map: in its own panel, and under the palette while it was the last one placed. */
function StampFields({ stamp }: { stamp: Stamp }) {
  return (
    <>
      <Slider
        id="stamp-rotation"
        label="Rotation"
        min={-180}
        max={180}
        step={15}
        value={stamp.rotation}
        shown={`${Math.round(stamp.rotation)}°`}
        onChange={(v) => editStamp(stamp.id, (s) => (s.rotation = v), `srot:${stamp.id}`)}
      />
      <Slider
        id="stamp-size"
        label="Size"
        min={0.25}
        max={6}
        step={0.05}
        value={stamp.scale}
        shown={`${stamp.scale.toFixed(2)}×`}
        onChange={(v) => editStamp(stamp.id, (s) => (s.scale = v), `sscale:${stamp.id}`)}
      />
    </>
  );
}

function StampPanel({ stamp, back }: { stamp: Stamp; back: React.ReactNode }) {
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
            <select id="stamp-kind" value={stamp.kind} onChange={(e) => editStamp(stamp.id, (s) => (s.kind = e.target.value as StampKind))}>
              {STAMP_KINDS.map((k) => (
                <option key={k} value={k}>
                  {STAMPS[k].label}
                </option>
              ))}
            </select>
          </div>
          <StampFields stamp={stamp} />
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

const LEVEL_TABS: { id: LevelTab; label: string }[] = [
  { id: 'level', label: 'Details' },
  { id: 'rooms', label: 'Rooms' },
  { id: 'events', label: 'Events' },
  { id: 'background', label: 'Background' },
  { id: 'map', label: 'Map' },
];

function LevelPanel({ doc, level }: { doc: MapDoc; level: Level }) {
  const tab = useStore((s) => s.levelTab);
  const index = doc.levels.findIndex((l) => l.id === level.id);
  const first = firstNumber(doc, level.id);
  const count = doc.levels.length;
  return (
    <>
      <header>
        <h2 id="inspector-title" tabIndex={-1}>
          Level {index + 1}
        </h2>
      </header>
      <InspectorTabs tabs={LEVEL_TABS} active={tab} onChange={(t) => useStore.setState({ levelTab: t })} />
      <div role="tabpanel" id="inspector-panel" aria-labelledby={`inspector-tab-${tab}`}>
        {tab === 'level' && (
          <form noValidate onSubmit={preventSubmit}>
            <div>
              <label htmlFor="level-name">Name</label>
              <small id="level-name-hint">Without a name it is called Level {index + 1}</small>
              <input
                id="level-name"
                className="full"
                value={level.name}
                autoComplete="off"
                aria-describedby="level-name-hint"
                onChange={(e) => updateLevel(level.id, { name: e.target.value }, `lname:${level.id}`)}
              />
            </div>
            <NumberField
              id="level-number"
              label="Number"
              hint={count === 1 ? 'The only level' : `1 to ${count}. The levels between move to make room.`}
              error={`A level is numbered 1 to ${count}`}
              min={1}
              max={count}
              value={index + 1}
              onCommit={(v) => setLevelNumber(level.id, v)}
            />
            <InPlaceText
              key={level.id}
              id="level-intro"
              label="Introduction"
              hint="Markdown"
              value={level.intro}
              onChange={(v) => updateLevel(level.id, { intro: v }, `lintro:${level.id}`)}
            />
          </form>
        )}

        {tab === 'events' && <EventTables level={level} />}

        {tab === 'background' && <BackgroundSection level={level} />}

        {tab === 'rooms' &&
          (level.rooms.length ? (
            <ul className="list">
              {level.rooms.map((r, i) => (
                <li key={r.id}>
                  <button type="button" onClick={() => useStore.getState().select({ kind: 'room', id: r.id })}>
                    <span>{r.name.trim() ? `${first + i}: ${r.name.trim()}` : `${first + i}: Unnamed`}</span>
                    {r.adversaries.length > 0 && (
                      <small>
                        {r.adversaries.length} {r.adversaries.length === 1 ? 'adversary' : 'adversaries'}
                      </small>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="empty">
              <p>No rooms on this level</p>
            </div>
          ))}

        {tab === 'map' && <MapSettings doc={doc} />}
      </div>
    </>
  );
}

/** The level's random event tables, each a panel. */
function EventTables({ level }: { level: Level }) {
  // The table just added, so its title gets focus.
  const [added, setAdded] = useState<string | null>(null);
  return (
    <>
      {level.eventTables.map((t, i) => (
        <EventTablePanel key={t.id} table={t} index={i} count={level.eventTables.length} autoFocus={t.id === added} />
      ))}
      {!level.eventTables.length && (
        <div className="empty">
          <p>No event tables on this level</p>
        </div>
      )}
      <div>
        <button type="button" onClick={() => setAdded(addEventTable())}>
          <Icon name="plus" />
          Add event table
        </button>
      </div>
    </>
  );
}

/** One random event table of the current level: when to roll, the die, and a result for each roll. */
function EventTablePanel({ table, index, count, autoFocus }: { table: EventTable; index: number; count: number; autoFocus: boolean }) {
  const changeDie = (die: number) => {
    const dropped = table.entries.slice(die).filter((e) => e.trim()).length;
    setEventTableDie(table.id, die);
    // Undo brings the rows back, so the change is made at once and the status line says so (owner, 2026-12-20).
    if (dropped) {
      const rows = dropped === 1 ? '1 filled row was' : `${dropped} filled rows were`;
      announce(`A d${die} has ${die} rows, so ${rows} removed. Undo (${formatShortcut('Mod+Z')}) brings ${dropped === 1 ? 'it' : 'them'} back.`, { tone: 'info' });
    }
  };
  const id = `events-${table.id}`;
  return (
    <section aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`}>
        <input
          value={table.title}
          placeholder="Random events"
          aria-label="Table title"
          autoComplete="off"
          autoFocus={autoFocus}
          onChange={(e) => updateEventTable(table.id, { title: e.target.value }, `evt:${table.id}:title`)}
        />
      </h3>
      <div>
        <form noValidate onSubmit={preventSubmit}>
          <div>
            <label htmlFor={`${id}-trigger`}>When to roll</label>
            <small id={`${id}-trigger-hint`}>Such as a new room, loitering or noise</small>
            <input
              id={`${id}-trigger`}
              className="full"
              value={table.trigger}
              autoComplete="off"
              aria-describedby={`${id}-trigger-hint`}
              onChange={(e) => updateEventTable(table.id, { trigger: e.target.value }, `evt:${table.id}:trigger`)}
            />
          </div>
          <Choices
            name={`${id}-die`}
            legend="Die"
            row
            value={String(table.die)}
            options={EVENT_DICE.map((d) => [String(d), `d${d}`])}
            onChange={(v) => changeDie(Number(v))}
          />
          <table className="wrap">
            <thead>
              <tr>
                <th scope="col" className="num">
                  Roll
                </th>
                <th scope="col">Result</th>
              </tr>
            </thead>
            <tbody>
              {table.entries.map((entry, i) => (
                <tr key={i}>
                  <td className="num">{i + 1}</td>
                  <td>
                    <textarea
                      rows={1}
                      value={entry}
                      placeholder="–"
                      aria-label={`Result of a ${i + 1}`}
                      onChange={(e) => updateEventEntry(table.id, i, e.target.value, `evt:${table.id}:${i}`)}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <OrderButtons
            index={index}
            count={count}
            what={table.title.trim() || 'Random events'}
            onMove={(d) => moveEventTable(table.id, d)}
            onRemove={() => removeEventTable(table.id)}
          />
        </form>
      </div>
    </section>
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
      <NumberField
        id="number-size"
        label="Number size"
        hint="8 to 60"
        error="The number size is 8 to 60"
        min={8}
        max={60}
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

/** The tools with options of their own, which the inspector shows under the tool's name. */
const TOOLS_WITH_OPTIONS: readonly Tool[] = ['pen', 'corridor', 'stamp', 'background'];

/** The options of the tool in use. `placed` is the object selected while the Objects tool is in use: the one
    it has just put on the map, as a rule. */
function ToolPanel({ tool, level, placed, back }: { tool: Tool; level: Level; placed?: Stamp; back: React.ReactNode }) {
  return (
    <>
      <header>
        {back}
        <h2 id="inspector-title" tabIndex={-1}>
          {toolName(tool)}
        </h2>
      </header>
      <div>
        {tool === 'pen' && <PenOptions />}
        {tool === 'corridor' && <CorridorOptions />}
        {tool === 'background' && <BackgroundSection level={level} />}
        {tool === 'stamp' && <ObjectChoices />}
        {placed && (
          <section aria-labelledby="placed-title">
            <h3 id="placed-title">Selected: {STAMPS[placed.kind].label}</h3>
            <div>
              <form noValidate onSubmit={preventSubmit}>
                <StampFields stamp={placed} />
              </form>
            </div>
          </section>
        )}
      </div>
    </>
  );
}

function PenOptions() {
  const penSize = useStore((s) => s.penSize);
  const penColor = useStore((s) => s.penColor);
  const inkColor = useStore((s) => s.doc.settings.inkColor);
  return (
    <form noValidate onSubmit={preventSubmit}>
      <div>
        <label htmlFor="pen-colour">Colour</label>
        <div>
          <input type="color" id="pen-colour" value={penColor} onChange={(e) => useStore.setState({ penColor: e.target.value })} />
          {penColor !== inkColor && (
            <button type="button" onClick={() => useStore.setState({ penColor: inkColor })}>
              Use the map’s ink
            </button>
          )}
        </div>
      </div>
      <Slider
        id="pen-size"
        label="Thickness"
        min={1}
        max={24}
        step={0.5}
        value={penSize}
        shown={String(penSize)}
        onChange={(v) => useStore.setState({ penSize: v })}
      />
    </form>
  );
}

function CorridorOptions() {
  const width = useStore((s) => s.doc.settings.corridorWidth);
  return (
    <form noValidate onSubmit={preventSubmit}>
      <Slider
        id="new-corridor-width"
        label="Width of new corridors"
        min={4}
        max={80}
        step={1}
        value={width}
        shown={String(width)}
        onChange={(v) =>
          useStore.getState().change(
            (d) => {
              d.settings.corridorWidth = v;
            },
            { key: 'corridor-width-default' },
          )
        }
      />
    </form>
  );
}

/** The objects to place, drawn as the map draws them: in its ink, on its paper. */
function ObjectChoices() {
  const chosen = useStore((s) => s.stampKind);
  const { inkColor, paperColor } = useStore((s) => s.doc.settings);
  return (
    <form noValidate onSubmit={preventSubmit}>
      <fieldset className="pictures">
        <legend>Object to place</legend>
        {STAMP_KINDS.map((k) => (
          <label key={k}>
            <input type="radio" name="object" value={k} checked={k === chosen} onChange={() => useStore.setState({ stampKind: k })} />
            <svg viewBox="-18 -18 36 36" aria-hidden="true">
              <rect x={-18} y={-18} width={36} height={36} fill={paperColor} />
              {STAMPS[k].art({ ink: inkColor, paper: paperColor })}
            </svg>
            <span>{STAMPS[k].label}</span>
          </label>
        ))}
      </fieldset>
    </form>
  );
}

export function Inspector() {
  const doc = useStore((s) => s.doc);
  const level = useStore(currentLevel);
  const sel = useStore((s) => s.selection);
  const tool = useStore((s) => s.tool);
  const toolPicked = useStore((s) => s.toolPicked);
  const hasOptions = TOOLS_WITH_OPTIONS.includes(tool);

  // The way back, first in the header as a list-detail's back button is. The focus goes to the heading of the
  // panel it opens, since the button it was on is gone.
  const back = (label: string, go: () => void) => (
    <button
      type="button"
      onClick={() => {
        go();
        requestAnimationFrame(() => document.getElementById('inspector-title')?.focus());
      }}
    >
      <Icon name="arrow-left" />
      {label}
    </button>
  );
  const { select, setTool } = useStore.getState();
  // From something selected: to the options of the tool in use, or to the level.
  const backFromSelection = back(hasOptions ? toolName(tool) : levelLabel(doc, level), () => select(null));

  // The Objects tool selects what it places. Its palette stays, with the placed object's fields under it, so
  // the next object is one press away.
  const placed = tool === 'stamp' && sel?.kind === 'stamp' ? level.stamps.find((x) => x.id === sel.id) : undefined;

  const selected = () => {
    if (sel?.kind === 'room') {
      const room = level.rooms.find((r) => r.id === sel.id);
      return room && <RoomPanel key={room.id} doc={doc} room={room} back={backFromSelection} />;
    }
    if (sel?.kind === 'corridor') {
      const c = level.corridors.find((x) => x.id === sel.id);
      return c && <CorridorPanel doc={doc} corridor={c} back={backFromSelection} />;
    }
    if (sel?.kind === 'stamp') {
      const s = level.stamps.find((x) => x.id === sel.id);
      return s && <StampPanel stamp={s} back={backFromSelection} />;
    }
    if (sel?.kind === 'scribble') {
      const s = level.scribbles.find((x) => x.id === sel.id);
      return s && <ScribblePanel scribble={s} back={backFromSelection} />;
    }
  };

  // The later of the two shows: the tool picked, or the thing selected.
  const panel = placed || (hasOptions && toolPicked) ? undefined : selected();
  if (panel) return panel;
  if (hasOptions) {
    const toLevel = back(levelLabel(doc, level), () => {
      select(null);
      setTool('select');
    });
    return <ToolPanel key={tool} tool={tool} level={level} placed={placed} back={toLevel} />;
  }
  return <LevelPanel key={level.id} doc={doc} level={level} />;
}
