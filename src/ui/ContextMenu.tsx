import { useEffect, useLayoutEffect, useRef } from 'react';
import { useStore, type MenuTarget } from '../store/store';
import { menuEntries } from './menuEntries';

export function openContextMenu(x: number, y: number, target: MenuTarget) {
  useStore.setState({ contextMenu: { x, y, target } });
}

export function closeContextMenu() {
  if (useStore.getState().contextMenu) useStore.setState({ contextMenu: null });
}

/** Long tap on touch screens opens the context menu (iOS has no contextmenu event). */
export const LONG_TAP_MS = 550;

/** The right-click / long-tap menu: commands for the thing under the pointer. */
export function ContextMenu() {
  const menu = useStore((s) => s.contextMenu);
  // Rebuild on every change so disabled states stay current.
  useStore((s) => s.doc);
  useStore((s) => s.levelId);
  const ref = useRef<HTMLDivElement>(null);
  const entries = menu ? menuEntries(menu.target) : [];
  const open = !!menu && entries.length > 0;

  // Keep the menu on screen, and take focus so the arrow keys work.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!menu || !el) return;
    const r = el.getBoundingClientRect();
    const x = menu.x + r.width > innerWidth - 4 ? Math.max(4, menu.x - r.width) : menu.x;
    const y = menu.y + r.height > innerHeight - 4 ? Math.max(4, innerHeight - 4 - r.height) : menu.y;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.focus();
  }, [menu]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Element;
      if (ref.current?.contains(t)) return;
      // The button that opened a dropdown toggles it itself.
      if (t.closest?.(`[data-menu-owner="${useStore.getState().contextMenu?.target.kind}"]`)) return;
      closeContextMenu();
      // A press on the map only closes the menu; it doesn't also select, pan or draw.
      if (t.closest?.('.map-canvas')) e.stopPropagation();
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('wheel', closeContextMenu, { capture: true, passive: true });
    window.addEventListener('resize', closeContextMenu);
    window.addEventListener('blur', closeContextMenu);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('wheel', closeContextMenu, { capture: true });
      window.removeEventListener('resize', closeContextMenu);
      window.removeEventListener('blur', closeContextMenu);
    };
  }, [open]);

  if (!menu || !open) return null;

  const onKeyDown = (e: React.KeyboardEvent) => {
    // Keys stay in the menu: Delete or Escape here must not act on the map too.
    e.stopPropagation();
    const items = [...(ref.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])];
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      const next = i < 0 ? (step > 0 ? 0 : items.length - 1) : (i + step + items.length) % items.length;
      items[next]?.focus();
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      items[e.key === 'Home' ? 0 : items.length - 1]?.focus();
    } else if (e.key === 'Escape' || e.key === 'Tab') {
      e.preventDefault();
      closeContextMenu();
      // Back to the dropdown's button, if a button opened it.
      document.querySelector<HTMLElement>(`[data-menu-owner="${menu.target.kind}"]`)?.focus();
    }
  };

  return (
    <div
      ref={ref}
      className="context-menu"
      role="menu"
      tabIndex={-1}
      style={{ left: menu.x, top: menu.y }}
      onKeyDown={onKeyDown}
      onContextMenu={(e) => e.preventDefault()}
    >
      {entries.map((e, i) =>
        e === 'separator' ? (
          <div key={i} className="menu-sep" role="separator" />
        ) : (
          <button
            key={i}
            role="menuitem"
            className={e.danger ? 'danger' : undefined}
            disabled={e.disabled}
            onClick={() => {
              closeContextMenu();
              e.run();
            }}
          >
            <span>{e.label}</span>
            {e.shortcut && <kbd>{e.shortcut}</kbd>}
          </button>
        ),
      )}
    </div>
  );
}
