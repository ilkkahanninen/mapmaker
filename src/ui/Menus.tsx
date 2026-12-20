import { flushSync } from 'react-dom';
import { closeMenu, openMenu } from '@ds/components/menu.js';
import { formatShortcut } from '@ds/components/keys.js';
import { useStore, type MenuTarget } from '../store/store';
import { menuEntries, type MenuEntry } from './menuEntries';

/** Long tap on touch screens opens the context menu (iOS has no contextmenu event). */
export const LONG_TAP_MS = 550;

/** The menu of what was right-clicked or long-tapped, opened at the pointer. */
export function openContextMenu(x: number, y: number, target: MenuTarget) {
  // Its items are drawn for the target before the menu opens.
  flushSync(() => useStore.setState({ contextMenu: { x, y, target } }));
  const menu = document.getElementById('map-menu');
  if (menu?.querySelector('[role="menuitem"]')) openMenu(menu, { at: { x, y } });
}

export function closeContextMenu() {
  closeMenu({ restoreFocus: false });
}

/**
 * The File and Edit menus, and the context menu of the map and the level tabs: the design system's
 * Menu. The Edit menu's items own their shortcuts. The context menu's items show theirs, which the
 * map's own key handling runs for the selection.
 */
export function Menus() {
  const target = useStore((s) => s.contextMenu?.target);
  // Drawn again on every change, so what is unavailable stays current.
  useStore((s) => s.doc);
  useStore((s) => s.levelId);
  useStore((s) => s.past.length);
  useStore((s) => s.future.length);
  return (
    <>
      <Menu id="file-menu" label="File" entries={menuEntries({ kind: 'file' })} />
      <Menu id="edit-menu" label="Edit" entries={menuEntries({ kind: 'edit' })} owns />
      <Menu id="map-menu" label="Commands" entries={target ? menuEntries(target) : []} />
    </>
  );
}

function Menu({ id, label, entries, owns = false }: { id: string; label: string; entries: MenuEntry[]; owns?: boolean }) {
  return (
    <div id={id} role="menu" aria-label={label} popover="manual">
      {entries.map((e, i) =>
        e === 'separator' ? (
          <hr key={i} />
        ) : (
          <button
            key={`${i}:${e.label}`}
            type="button"
            role="menuitem"
            aria-disabled={e.disabled || undefined}
            data-ds-shortcut={owns ? e.keys : undefined}
            onClick={() => {
              if (!e.disabled) e.run();
            }}
          >
            {e.label}
            {e.keys && <kbd>{formatShortcut(e.keys)}</kbd>}
          </button>
        ),
      )}
    </div>
  );
}
