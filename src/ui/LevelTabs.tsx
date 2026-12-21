import { firstNumber, levelLabel } from '../model/links';
import { addLevel } from '../store/actions';
import { useRef } from 'react';
import { currentLevel, useStore } from '../store/store';
import { Icon } from './Icon';
import { LONG_TAP_MS, openContextMenu } from './Menus';

/** The tab of a level, which labels the map's panel while that level is shown. */
export const levelTabId = (id: string) => `level-tab-${id}`;

/** The design system's tabs above the map, one for each level (PageUp and PageDown also switch). */
export function LevelTabs() {
  const doc = useStore((s) => s.doc);
  const current = useStore(currentLevel);
  const setLevel = useStore((s) => s.setLevel);
  // Right-click or long tap on a tab opens that level's menu.
  const touch = useRef<{ timer: number; x: number; y: number; opened: boolean } | null>(null);
  const lastPointer = useRef('mouse');
  const endTouch = () => {
    if (touch.current) clearTimeout(touch.current.timer);
  };
  const menuHandlers = (id: string) => ({
    onContextMenu: (e: React.MouseEvent) => {
      e.preventDefault();
      if (lastPointer.current === 'mouse') openContextMenu(e.clientX, e.clientY, { kind: 'level', id });
    },
    onPointerDown: (e: React.PointerEvent) => {
      lastPointer.current = e.pointerType;
      endTouch();
      if (e.pointerType === 'mouse') return;
      const { clientX: x, clientY: y } = e;
      touch.current = {
        x,
        y,
        opened: false,
        timer: window.setTimeout(() => {
          if (touch.current) touch.current.opened = true;
          openContextMenu(x, y, { kind: 'level', id });
        }, LONG_TAP_MS),
      };
    },
    onPointerMove: (e: React.PointerEvent) => {
      const t = touch.current;
      if (t && Math.hypot(e.clientX - t.x, e.clientY - t.y) > 8) endTouch();
    },
    onPointerUp: endTouch,
    onPointerCancel: endTouch,
  });

  return (
    <div>
      <div role="tablist" aria-label="Levels">
        {doc.levels.map((level) => {
          const first = firstNumber(doc, level.id);
          const n = level.rooms.length;
          const range = n === 0 ? '' : n === 1 ? `${first}` : `${first}–${first + n - 1}`;
          const selected = level.id === current.id;
          return (
            <button
              key={level.id}
              type="button"
              role="tab"
              id={levelTabId(level.id)}
              aria-selected={selected}
              aria-controls="map-panel"
              tabIndex={selected ? 0 : -1}
              onClick={(e) => {
                // The tap that opened the menu doesn't also switch levels.
                if (touch.current?.opened) {
                  touch.current = null;
                  e.preventDefault();
                } else setLevel(level.id);
              }}
              {...menuHandlers(level.id)}
            >
              {levelLabel(doc, level)}
              {range && <small>{range}</small>}
            </button>
          );
        })}
      </div>
      <button type="button" onClick={addLevel}>
        <Icon name="plus" /> Add level
      </button>
    </div>
  );
}
