// The visual tests: every screen of the editor, opened in headless Chrome at each width and measured
// by the design system's audit. Screenshots, findings.txt and index.html go to build/visual.
//
//   npm run test:visual               every screen
//   npm run test:visual -- room       the screens whose name holds "room"
//
// The app is the build made with --mode visual: every load starts from the map in
// src/visual/fixture.ts, and nothing is saved, so no screen depends on the screens before it.
// A screen that isn't enforced yet is only reported. See the design system's
// integrations/README.md, step 3.

/** The store, reachable in the visual build only. */
const store = (js) => `window.mapmaker.getState()${js}`;
const READY = 'window.mapmaker?.getState().ready';

/** Selects something on the map, as a click on it would. */
const select = (kind, id) => async (page) => {
  await page.eval(store(`.select({ kind: ${JSON.stringify(kind)}, id: ${JSON.stringify(id)} })`));
};

/** A point of the map, in the window: where (x, y) of the drawing is on screen now. */
const onMap = (page, x, y) =>
  page.eval(`(() => {
    const { view } = ${store('')};
    const r = document.querySelector('.map-canvas').getBoundingClientRect();
    return { x: r.left + view.x + ${x} * view.zoom, y: r.top + view.y + ${y} * view.zoom };
  })()`);

/** Clicks the first element that matches the selector and holds the text. */
async function clickText(page, selector, text) {
  const found = await page.eval(`(() => {
    const el = [...document.querySelectorAll(${JSON.stringify(selector)})].find((e) => e.textContent.trim().includes(${JSON.stringify(text)}));
    if (!el) return null;
    el.scrollIntoView({ block: 'center' });
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  })()`);
  if (!found) throw new Error(`No ${selector} holds "${text}"`);
  await page.clickAt(found);
}

/** An inspector tab, a level's tab and a tool of the rail, by their words. */
const tab = (text) => (page) => clickText(page, '#inspector [role=tab]', text);
const level = (text) => (page) => clickText(page, '[aria-label=Levels] [role=tab]', text);
const tool = (word) => (page) => clickText(page, '[aria-label=Tools] button', word);
const steps = (...all) => async (page) => {
  for (const step of all) await step(page);
};

const EMPTY_MAP = {
  version: 2,
  title: 'Untitled Map',
  levels: [{ id: 'empty', name: '', intro: '', rooms: [], corridors: [], scribbles: [], stamps: [], background: null, eventTables: [] }],
  levelLinks: [],
  settings: { startNumber: 1, paperColor: '#f1ead9', inkColor: '#27357e', pageSize: 'A4', corridorWidth: 28, numberSize: 18 },
};

const MOST = [820, 1300, 1700];
const ONE = [1300];

export default {
  start: { files: 'build/visual-app' },
  out: 'build/visual',
  // A tablet's width as a touch screen, a laptop's and a wide desktop's. No phone layout (owner, 2026-12-20).
  widths: MOST,
  touchUpTo: 820,
  height: 900,
  timezone: 'Europe/Helsinki',
  allow: [
    {
      selector: '.map-canvas',
      reason: "the map is the user's drawing: its colours are the map's paper and ink settings, and its type is the print's",
    },
    { selector: '.print-root', reason: 'the printed pages keep their own type and colours (owner, 2026-12-20)' },
  ],

  // Every screen is enforced.
  screens: [
    // The Level panel, shown when nothing is selected.
    { name: 'level', path: '/', ready: READY, widths: MOST },
    { name: 'level-rooms', path: '/', ready: READY, widths: ONE, setup: tab('Rooms') },
    { name: 'level-events', path: '/', ready: READY, widths: ONE, setup: tab('Events') },
    { name: 'level-background', path: '/', ready: READY, widths: ONE, setup: tab('Background') },
    { name: 'level-map', path: '/', ready: READY, widths: ONE, setup: tab('Map') },
    // A number size out of range: it stays in the box, with its error, when the user leaves it.
    {
      name: 'level-map-error',
      path: '/',
      ready: READY,
      widths: ONE,
      setup: steps(tab('Map'), async (page) => {
        await page.click('#number-size');
        await page.eval("document.getElementById('number-size').select()");
        await page.type('90');
        await page.press('Tab');
      }),
    },
    { name: 'level-background-empty', path: '/', ready: READY, widths: ONE, setup: steps(level('The Sunken Vault'), tab('Background')) },
    { name: 'level-2', path: '/', ready: READY, widths: ONE, setup: level('The Undercroft') },

    // The Room panel, on a room with adversaries, a full description and links.
    { name: 'room', path: '/', ready: READY, widths: MOST, setup: select('room', 'r5') },
    // The description opened for editing: its text box, and the lightning bullet beside it.
    { name: 'room-edit', path: '/', ready: READY, widths: ONE, setup: steps(select('room', 'r5'), (page) => clickText(page, '#inspector [data-ds-inplace-edit]', 'Edit')) },
    {
      name: 'room-mention',
      path: '/',
      ready: READY,
      widths: ONE,
      setup: steps(select('room', 'r5'), async (page) => {
        await clickText(page, '#inspector [data-ds-inplace-edit]', 'Edit');
        await page.eval("(() => { const t = document.getElementById('room-description'); t.setSelectionRange(t.value.length, t.value.length); })()");
        await page.press('Enter');
        await page.type('- Stairs down to [[s');
      }),
    },
    { name: 'room-adversaries', path: '/', ready: READY, widths: ONE, setup: steps(select('room', 'r5'), tab('Adversaries')) },
    { name: 'room-links', path: '/', ready: READY, widths: ONE, setup: steps(select('room', 'r10'), tab('Links')) },
    // Add link with no room chosen: the error under the combobox.
    { name: 'room-links-error', path: '/', ready: READY, widths: ONE, setup: steps(select('room', 'r10'), tab('Links'), (page) => clickText(page, '#inspector-panel button', 'Add link')) },

    // The other panels.
    { name: 'corridor', path: '/', ready: READY, widths: ONE, setup: select('corridor', 'c4') },
    { name: 'object', path: '/', ready: READY, widths: ONE, setup: select('stamp', 't9') },
    { name: 'scribble', path: '/', ready: READY, widths: ONE, setup: select('scribble', 's1') },

    // The tools with options of their own, in the inspector.
    { name: 'tool-pen', path: '/', ready: READY, widths: ONE, setup: tool('Pen') },
    { name: 'tool-corridor', path: '/', ready: READY, widths: ONE, setup: tool('Corridor') },
    { name: 'tool-objects', path: '/', ready: READY, widths: [820, 1300], setup: tool('Objects') },
    // An object just placed: the palette stays, and the object's own fields come under it.
    {
      name: 'tool-objects-placed',
      path: '/',
      ready: READY,
      widths: [820, 1300],
      setup: steps(tool('Objects'), async (page) => page.clickAt(await onMap(page, 1450, 900))),
    },
    { name: 'tool-background', path: '/', ready: READY, widths: ONE, setup: tool('Image') },
    {
      name: 'tool-background-empty',
      path: '/',
      ready: READY,
      widths: ONE,
      setup: steps(level('The Sunken Vault'), tool('Image')),
    },

    // Menus, the design system's since the first slice.
    { name: 'menu-file', path: '/', ready: READY, widths: ONE, full: false, enforced: true, setup: (page) => page.click('[aria-controls=file-menu]') },
    { name: 'menu-edit', path: '/', ready: READY, widths: ONE, full: false, enforced: true, setup: (page) => page.click('[aria-controls=edit-menu]') },
    {
      name: 'context-room',
      path: '/',
      ready: READY,
      widths: [820, 1300],
      full: false,
      enforced: true,
      setup: async (page) => page.contextAt(await onMap(page, 395, 440)),
    },
    { name: 'context-map', path: '/', ready: READY, widths: ONE, full: false, enforced: true, setup: async (page) => page.contextAt(await onMap(page, 1450, 900)) },
    // A level's menu, from its tab: a right-click, or a long press on touch, which doesn't switch the level.
    {
      name: 'context-level',
      path: '/',
      ready: READY,
      widths: [820, 1300],
      full: false,
      enforced: true,
      setup: async (page) =>
        page.contextAt(
          await page.eval(`(() => {
            const r = document.querySelectorAll('[aria-label=Levels] [role=tab]')[1].getBoundingClientRect();
            return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
          })()`),
        ),
    },

    // The tip over a room's notice mark: room 11 has no name and no description.
    {
      name: 'notice',
      path: '/',
      ready: READY,
      widths: ONE,
      full: false,
      setup: async (page) => {
        // The map is fitted to the window after the app starts: find the mark once it has stopped moving.
        await page.settle();
        await page.hoverAt(await page.point('.room-notice'));
        await page.wait("document.querySelector('[role=tooltip]:popover-open')");
      },
    },

    // New map asks first.
    {
      name: 'new-map',
      path: '/',
      ready: READY,
      widths: ONE,
      full: false,
      enforced: true,
      setup: async (page) => {
        await page.click('[aria-controls=file-menu]');
        await clickText(page, '#file-menu [role=menuitem]', 'New map');
        await page.wait("document.querySelector('dialog:modal')");
      },
    },

    // The printed pages, laid out as printed but in one long page. The print view is drawn when the
    // browser is about to print. It keeps its own type and colours (owner, 2026-12-20).
    {
      name: 'print',
      path: '/',
      ready: READY,
      widths: [794],
      media: 'print',
      touch: false,
      enforced: true,
      setup: async (page) => {
        await page.eval("window.dispatchEvent(new Event('beforeprint'))");
        await page.wait("document.querySelector('.print-root .print-level')");
      },
    },

    // A new, empty map.
    { name: 'empty', path: '/', ready: READY, widths: [820, 1300], setup: (page) => page.eval(store(`.replaceDoc(${JSON.stringify(EMPTY_MAP)}, false)`)) },
  ].map((screen) => ({ ...screen, enforced: true })),
};
