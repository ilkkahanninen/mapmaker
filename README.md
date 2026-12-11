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
| Select | V | Click to select, drag to move, drag empty space to pan. Handles resize rooms, move polygon corners, bend corridors, rotate and scale objects. Double-click or Alt-click a corner or bend to remove it. |
| Rectangle | R | Drag to draw a room. It gets the next number and its name field is focused. |
| Polygon | P | Click corners; click the first corner, double-click or press Enter to finish. Backspace removes the last corner, Esc cancels. |
| Corridor | C | Drag from one room to another. |
| Pen | D | Freehand ink. |
| Objects | S | Pick a symbol (doors, stairs, hatch, pit…) and click to place. |
| Background | B | Drag the background image; scroll to scale it. Upload it in the Map panel. |

- **Navigation:** two-finger scroll pans, pinch or ⌘/Ctrl+scroll zooms, space-drag or middle-drag pans. F fits the map, +/− zoom, G toggles snap-to-grid.
- **Editing:** ⌘Z / ⇧⌘Z undo and redo, Delete removes the selection, ⌘D duplicates, arrow keys nudge (Shift for 10 px).
- **Rooms are numbered by their order.** Deleting a room renumbers the rest. Change a room's number with the ↑/↓ buttons or the number field in its panel.
- **Printing:** Print… (or ⌘P) produces the map page and then the key: each room's name, markdown description and links, e.g. `→ 4: Flooded Grotto (Crawlway)`. Each arrow shows the direction the corridor leaves the room. Choose A4 or Letter in the Map panel.
- **Saving:** the map is autosaved in the browser (IndexedDB). Save and Open… export and import `.mapmaker.json` files, including the background image.

## Code map

- `src/model`: document types, geometry, room numbering and links (pure, unit-tested)
- `src/store`: zustand store with undo history, document actions, persistence
- `src/canvas`: SVG renderer shared by the editor and print (`MapLayers`), interactive canvas and tools (`MapCanvas`), selection handles
- `src/stamps/library.tsx`: object symbols, to add more
- `src/ui`: top bar, toolbar, tool options, inspector panels
- `src/print/PrintView.tsx`: print-only pages
