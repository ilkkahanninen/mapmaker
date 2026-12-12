import { firstNumber, levelLabel } from '../model/links';
import { addLevel } from '../store/actions';
import { useRef } from 'react';
import { currentLevel, useStore } from '../store/store';
import { LONG_TAP_MS, openContextMenu } from './ContextMenu';

/** Sheet-style tabs under the map for switching levels (PageUp / PageDown also work). */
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
    <nav className="level-tabs" aria-label="Levels">
      {doc.levels.map((level, i) => {
        const first = firstNumber(doc, level.id);
        const n = level.rooms.length;
        const range = n === 0 ? '' : n === 1 ? `${first}` : `${first}–${first + n - 1}`;
        const named = level.name.trim();
        return (
          <button
            key={level.id}
            className={`level-tab ${level.id === current.id ? 'active' : ''}`}
            aria-current={level.id === current.id ? 'page' : undefined}
            title={`${levelLabel(doc, level)}${range ? `, rooms ${range}` : ''}`}
            onClick={() => {
              // The tap that opened the menu doesn't also switch levels.
              if (touch.current?.opened) touch.current = null;
              else setLevel(level.id);
            }}
            {...menuHandlers(level.id)}
          >
            <span className="level-num">L{i + 1}</span>
            {named && <span className="level-name">{named}</span>}
            {range && <span className="level-range">{range}</span>}
          </button>
        );
      })}
      <button className="level-tab add" title="Add a level" aria-label="Add a level" onClick={addLevel}>
        +
      </button>
    </nav>
  );
}
