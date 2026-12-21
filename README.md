# Mapmaker

A small editor for "pointmap"-style TTRPG maps: paper-cut rooms over a painted background, joined by paper-strip corridors, with ink scribbles and symbols. It prints the map plus a room key that lists each room's connections automatically.

```sh
git submodule update --init   # the design system, in designsystem/
npm install
npm run dev           # http://localhost:5173
npm test              # unit tests (geometry, links, history, the app's stylesheet)
npm run test:visual   # every screen in headless Chrome, checked and pictured (needs Chrome)
npm run build         # type-check + production build into dist/
npm run check         # all three, as CI runs them on every push
```

The editor is built from the components of a [design system](https://github.com/ilkkahanninen/designsystem), pinned as a git submodule. `DESIGN_SYSTEM=../designsystem npm run dev` runs it against a working copy instead.

## Using it

| Tool | Key | |
|---|---|---|
| Select | V | Click to select, drag to move, drag empty space to pan. Moving a room takes the objects and ink in it along (and doors on its walls). Handles resize rooms, move polygon corners, bend corridors, rotate and scale objects. Double-click or Alt-click a corner or bend to remove it. |
| Rectangle | R | Drag to draw a room. It gets the next number and its name field is focused. |
| Polygon | P | Click corners; click the first corner, double-click or press Enter to finish. Backspace removes the last corner, Esc cancels. |
| Corridor | C | Drag from one room to another. A new corridor gets the same width as the one added before it; the tool's width slider, in the inspector, sets it before you draw. |
| Pen | D | Freehand ink. Its colour and thickness are in the inspector. |
| Objects | S | Pick an object in the inspector (doors, stairs, hatch, pit…) and click to place it. The one just placed can be turned and resized under the pictures. |
| Background | B | Drag the current level's background image; scroll to scale it. The inspector has its opacity, scale and lock, or *Upload image…* when there is no image yet, as the Level panel's Background tab does. |

- **Navigation:** two-finger scroll pans, pinch or ⌘/Ctrl+scroll zooms, space-drag or middle-drag pans. F fits the map, +/− zoom, G toggles snap-to-grid. The tools' and the view's keys work while the focus is in the map's pane. The keyboard button in the header lists them all (⌘/).
- **Editing:** ⌘Z / ⇧⌘Z undo and redo, Delete removes the selection, ⌘D duplicates, arrow keys nudge (Shift for 10 px).
- **Context menu:** right-click (or long tap on a touch screen) anything on the map for its commands: duplicate, convert a rectangle to a polygon, straighten a corridor or centre its ends, change an object's drawing order, delete. On a polygon corner, a corridor bend or a corridor end it also offers to delete that corner, remove that bend or centre that end. On empty map it offers to upload, replace or remove the level's background image and to delete the level; a level's tab has *Delete level* too.
- **Rooms are numbered by their order.** Deleting a room renumbers the rest. Change a room's number in its panel's Details tab. The room panel has tabs for the room's details (name and description), its adversaries and its links.
- **Object order:** objects that overlap are drawn in the order they were placed. Change it in the object's right-click menu or with ⌘↑ / ⌘↓ (one step) and ⇧⌘↑ / ⇧⌘↓ (to the front or back). One step means past the next object it overlaps.
- **Notices:** an amber ! next to a room's number marks a room with no title or no description. Hover it to see what's missing. The marks are only in the editor and never printed.
- **Corridor ends:** a corridor starts at its rooms' centres. Select it and drag the blue diamond at either end to move where it starts in that room, e.g. towards one end of a long hall for a door there. The end keeps its relative place when the room is moved or resized, and it can't leave the room: it stays half the corridor's width from the walls, so the corridor never shows outside the room. Double-click or Alt-click a diamond, or use the corridor's right-click menu, to put it back in the centre. The key's arrows follow the direction the corridor actually leaves the room.
- **Corridor features:** select a corridor to set them in its panel. Each end can have *No door*, a *Door* or a *Locked door*. A door is drawn where the corridor meets that room's wall, turned along the wall and sized to cover the gap; it follows when rooms move or the corridor bends. A locked door is drawn solid, with a keyhole. If both ends have a door but the corridor is so short that less than a door's thickness would be left between them, the two are joined into one door in the middle (and the key says "door"). *Stairs* (up or down) draw steps along the corridor, narrowing towards the bottom. A one-way *Passage* draws an arrow in the middle of the corridor. The key lists them from each room's side, e.g. `→ 2: Great Hall (Crawlway, door, stairs down, one-way out)`; a locked door reads `locked door`, or with a door at each end `doors with the near one locked` / `doors with the far one locked`.
- **Levels:** the tabs above the map switch levels (or press PageUp/PageDown), and *Add level* adds one. Each level has its own rooms, corridors, ink, objects and background image, plus a name and intro. The Level panel, shown when nothing is selected, has tabs for the level's details, its rooms, random events and background image, and the map's style. Numbering runs on across levels: if level 1 has rooms 1–20, level 2 starts at 21. Changing the level's number in the Level panel's Details tab moves the level and renumbers its rooms.
- **Links between levels:** in a room panel's Links tab, choose a room on another level (type part of its name) and press *Add link*. The link's label (e.g. "Chute") can be typed straight away. Links show ↓↓ towards a lower level and ↑↑ towards a higher one, in the panel, as a blue marker under the room's number on the map (editor only) and in the printed key. Click a link to jump to that room.
- **Lightning bullets:** in a room description, a list line that starts with ⚡ (`- ⚡ The sea battering the coral is almost deafening here.`) gets a lightning bolt instead of a round bullet, for the room's first impression. While the text is edited, the *Lightning bullet* button turns the line with the cursor into such a line, or back.
- **Room mentions:** type `[[` in a room description to pick another room (type part of its number or name to narrow the list; ↑/↓ and Enter, or click). It shows as `[[12]]` while editing and as the room's title, e.g. *12: Cellar*, in the formatted text and the printed key. Mentions follow the room when it is renumbered or renamed (they are saved with the room's id); click one in the formatted text to go to that room. A mention of a deleted room shows as `[[?]]`, and the room with it gets a notice.
- **Adversaries:** add creatures or NPCs to a room in its panel's Adversaries tab (*Add adversary*): a name, a stats line (`STR 2, DEX 2, WIL 10, 2 hp`), a short description and markdown abilities (`**Psychic Scream:** …`). In the editor each adversary shows as a red token with its initial under the room's number: hover it for its name, click it to open the room's Adversaries tab, drag it to another room, or right-click it to duplicate or delete it. The tokens aren't printed; the key prints each adversary as a stat block after its room.
- **Random events:** each level can have roll tables, set up in the Level panel's Events tab (*Add event table*): a title, when to roll (`New room, loitering or noise`), a die (d4–d20) and one row per face, with inline markdown. Changing the die adds empty rows or drops rows from the end. If any of those were filled in, the status line says so, and Undo brings them back. The tables print at the start of the level's key; empty rows print blank, to fill in by hand.
- **Printing:** Print… (or ⌘P) prints each level as its map page followed by its key (random event tables first): each room's name, markdown description, links and adversary stat blocks, e.g. `→ 4: Flooded Grotto (Crawlway)` or `↓↓ 21: Cellar (The Undercroft, Chute)`. Corridor arrows show the direction the corridor leaves the room. Choose A4 or Letter in the Level panel's Map tab.
- **Saving:** the map is autosaved in the browser (IndexedDB). *File › Save* and *File › Open…* export and import `.mapmaker.json` files, including the background images; *File › New map* asks first and starts over (Undo brings the old map back). The *Edit* menu has Undo and Redo. Files from the first single-map version open as a one-level map.

## Code map

- `src/model`: document types (a map holds levels plus links between levels), geometry, numbering and links, file migration (pure, unit-tested)
- `src/store`: zustand store with undo history, document actions, persistence
- `src/canvas`: SVG renderer shared by the editor and print (`MapLayers`), interactive canvas and tools (`MapCanvas`), selection handles
- `src/stamps/library.tsx`: object symbols, to add more
- `src/ui`: header, tool rail, level tabs, inspector panels
- `src/print/PrintView.tsx`: print-only pages, with their own type and colours
- `src/app.css`: the editor's own styles, few and in the design system's tokens only (`src/styles.test.ts` checks)
- `visual.config.mjs` and `src/visual/fixture.ts`: the visual tests' screens and the map they show
