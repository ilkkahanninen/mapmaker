# Mapmaker

A small editor for "pointmap"-style TTRPG maps: paper-cut rooms over a painted background, joined by paper-strip corridors, with ink scribbles and symbols. It prints the map plus a room key that lists each room's connections automatically.

```sh
npm install
npm run dev      # http://localhost:5173
npm test         # unit tests (geometry, links, history)
npm run build    # type-check + production build into dist/
```

## Using it

| Tool | Key | |
|---|---|---|
| Select | V | Click to select, drag to move, drag empty space to pan. Moving a room takes the objects and ink in it along (and doors on its walls). Handles resize rooms, move polygon corners, bend corridors, rotate and scale objects. Double-click or Alt-click a corner or bend to remove it. |
| Rectangle | R | Drag to draw a room. It gets the next number and its name field is focused. |
| Polygon | P | Click corners; click the first corner, double-click or press Enter to finish. Backspace removes the last corner, Esc cancels. |
| Corridor | C | Drag from one room to another. A new corridor gets the same width as the one added before it; the tool's Width slider at the top of the map sets it before you draw. |
| Pen | D | Freehand ink. |
| Objects | S | Pick a symbol (doors, stairs, hatch, pit…) and click to place. |
| Background | B | Drag the current level's background image; scroll to scale it. Upload it in the Level panel. |

- **Navigation:** two-finger scroll pans, pinch or ⌘/Ctrl+scroll zooms, space-drag or middle-drag pans. F fits the map, +/− zoom, G toggles snap-to-grid.
- **Editing:** ⌘Z / ⇧⌘Z undo and redo, Delete removes the selection, ⌘D duplicates, arrow keys nudge (Shift for 10 px).
- **Rooms are numbered by their order.** Deleting a room renumbers the rest. Change a room's number with the ↑/↓ buttons or the number field in its panel.
- **Object order:** objects that overlap are drawn in the order they were placed. Change it in the object's panel (*To back*, *Backward*, *Forward*, *To front*) or with ⌘↑ / ⌘↓ (one step) and ⇧⌘↑ / ⇧⌘↓ (to the front or back). One step means past the next object it overlaps.
- **Notices:** an amber ! next to a room's number marks a room with no title or no description. Hover it to see what's missing. The marks are only in the editor and never printed.
- **Corridor ends:** a corridor starts at its rooms' centres. Select it and drag the blue diamond at either end to move where it starts in that room, e.g. towards one end of a long hall for a door there. The end keeps its relative place when the room is moved or resized, and it can't leave the room: it stays half the corridor's width from the walls, so the corridor never shows outside the room. Double-click or Alt-click a diamond, or press *Centre ends* in the panel, to put it back in the centre. The key's arrows follow the direction the corridor actually leaves the room.
- **Corridor features:** select a corridor to tick its **Features**. *Door at …* draws a door where the corridor meets that room's wall, turned along the wall and sized to cover the gap; it follows when rooms move or the corridor bends. If both ends have a door but the corridor is so short that less than a door's thickness would be left between them, the two are joined into one door in the middle (and the key says "door"). *Stairs* draw steps along the corridor, narrowing towards the bottom; pick which way is up. *One-way* draws an arrow in the middle of the corridor; pick which way it goes. The key lists them from each room's side, e.g. `→ 2: Great Hall (Crawlway · door · stairs down · one-way out)`.
- **Levels:** the tabs under the map switch levels (or press PageUp/PageDown), and **+** adds one. Each level has its own rooms, corridors, ink, objects and background image, plus a name and intro (in the Level panel, shown when nothing is selected). Numbering runs on across levels: if level 1 has rooms 1–20, level 2 starts at 21. Reordering levels with ↑/↓ in the Level panel renumbers them.
- **Links between levels:** in a room's panel, *Link to another level* picks a room on another level and takes an optional label (e.g. "Chute"). Links show ↓↓ towards a lower level and ↑↑ towards a higher one, in the panel, as a blue badge on the map (editor only) and in the printed key. Click a link to jump to that room.
- **Adversaries:** add creatures or NPCs to a room in its panel (*+ Add adversary*): a name, a stats line (`STR 2, DEX 2, WIL 10, 2 hp`), a short description and markdown abilities (`**Psychic Scream:** …`). They aren't drawn on the map; the key prints each one as a stat block after its room.
- **Random events:** each level can have roll tables, set up in the Level panel (*+ Add event table*): a title, when to roll (`New room, loitering or noise`), a die (d4–d20) and one row per face, with inline markdown. Changing the die adds empty rows or drops rows from the end, asking first if any of those are filled in. The tables print at the start of the level's key; empty rows print blank, to fill in by hand.
- **Printing:** Print… (or ⌘P) prints each level as its map page followed by its key (random event tables first): each room's name, markdown description, links and adversary stat blocks, e.g. `→ 4: Flooded Grotto (Crawlway)` or `↓↓ 21: Cellar (The Undercroft · Chute)`. Corridor arrows show the direction the corridor leaves the room. Choose A4 or Letter in the Map style section.
- **Saving:** the map is autosaved in the browser (IndexedDB). Save and Open… export and import `.mapmaker.json` files, including the background images. Files from the first single-map version open as a one-level map.

## Code map

- `src/model`: document types (a map holds levels plus links between levels), geometry, numbering and links, file migration (pure, unit-tested)
- `src/store`: zustand store with undo history, document actions, persistence
- `src/canvas`: SVG renderer shared by the editor and print (`MapLayers`), interactive canvas and tools (`MapCanvas`), selection handles
- `src/stamps/library.tsx`: object symbols, to add more
- `src/ui`: top bar, toolbar, tool options, level tabs, inspector panels
- `src/print/PrintView.tsx`: print-only pages
