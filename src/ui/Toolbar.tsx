import { useState } from 'react';
import { STAMP_KINDS } from '../model/types';
import { STAMPS } from '../stamps/library';
import { currentLevel, useStore, type Tool } from '../store/store';
import { Icon } from './Icon';
import { uploadBackground } from './uploadBackground';

/** The tools: the full name for the tooltip, one word under the icon, the key and the sprite's icon. */
const TOOLS: { tool: Tool; label: string; word: string; key: string; icon: string }[] = [
  { tool: 'select', label: 'Select', word: 'Select', key: 'V', icon: 'pointer' },
  { tool: 'rect', label: 'Rectangle room', word: 'Rectangle', key: 'R', icon: 'rectangle' },
  { tool: 'polygon', label: 'Polygon room', word: 'Polygon', key: 'P', icon: 'polygon' },
  { tool: 'corridor', label: 'Corridor', word: 'Corridor', key: 'C', icon: 'route' },
  { tool: 'pen', label: 'Pen', word: 'Pen', key: 'D', icon: 'scribble' },
  { tool: 'stamp', label: 'Objects', word: 'Objects', key: 'S', icon: 'rubber-stamp' },
  { tool: 'background', label: 'Background image', word: 'Image', key: 'B', icon: 'photo' },
];

/** The design system's tool rail beside the map. The keys work while focus is in the map's pane. */
export function ToolRail() {
  const tool = useStore((s) => s.tool);
  const setTool = useStore((s) => s.setTool);
  return (
    <div role="toolbar" aria-label="Tools" aria-orientation="vertical">
      {TOOLS.map((t) => (
        <button
          key={t.tool}
          type="button"
          aria-pressed={tool === t.tool}
          data-ds-tooltip={t.label}
          data-ds-shortcut={t.key}
          onClick={() => setTool(t.tool)}
        >
          <Icon name={t.icon} />
          {t.word}
        </button>
      ))}
    </div>
  );
}

export function StampPreview({ kind, size = 36 }: { kind: (typeof STAMP_KINDS)[number]; size?: number }) {
  const { inkColor, paperColor } = useStore((s) => s.doc.settings);
  return (
    <svg width={size} height={size} viewBox="-18 -18 36 36" aria-hidden>
      {STAMPS[kind].art({ ink: inkColor, paper: paperColor })}
    </svg>
  );
}

export function StampPalette() {
  const stampKind = useStore((s) => s.stampKind);
  return (
    <div className="stamp-palette floating">
      <div className="palette-title">Objects</div>
      <div className="palette-grid">
        {STAMP_KINDS.map((k) => (
          <button
            key={k}
            className={`palette-item ${k === stampKind ? 'active' : ''}`}
            title={STAMPS[k].label}
            onClick={() => useStore.setState({ stampKind: k })}
          >
            <StampPreview kind={k} />
            <span>{STAMPS[k].label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function ToolOptions() {
  const tool = useStore((s) => s.tool);
  const penSize = useStore((s) => s.penSize);
  const penColor = useStore((s) => s.penColor);
  const inkColor = useStore((s) => s.doc.settings.inkColor);
  const corridorWidth = useStore((s) => s.doc.settings.corridorWidth);
  const bg = useStore((s) => currentLevel(s).background);
  const change = useStore((s) => s.change);
  const changeLevel = useStore((s) => s.changeLevel);
  const [error, setError] = useState<string | null>(null);

  // Options for the tools that have them: nothing else is shown.
  const hasOptions = tool === 'pen' || tool === 'corridor' || (tool === 'background' && (!bg || bg.locked));

  return (
    <>
      {hasOptions && (
        <div className="tool-options floating">
          {tool === 'background' && !bg && (
            <>
              <button onClick={async () => setError(await uploadBackground())}>Upload image…</button>
              {error && <span className="error">{error}</span>}
            </>
          )}
          {tool === 'background' && bg?.locked && (
            <label>
              <input
                type="checkbox"
                checked
                onChange={() =>
                  changeLevel((l) => {
                    if (l.background) l.background.locked = false;
                  })
                }
              />
              Locked
            </label>
          )}
          {tool === 'pen' && (
            <>
              <label>
                Size
                <input
                  type="range"
                  min={1}
                  max={24}
                  step={0.5}
                  value={penSize}
                  onChange={(e) => useStore.setState({ penSize: Number(e.target.value) })}
                />
              </label>
              <label>
                Colour
                <input type="color" value={penColor} onChange={(e) => useStore.setState({ penColor: e.target.value })} />
              </label>
              {penColor !== inkColor && (
                <button className="link" onClick={() => useStore.setState({ penColor: inkColor })}>
                  Use ink colour
                </button>
              )}
            </>
          )}
          {tool === 'corridor' && (
            <label>
              Width
              <input
                type="range"
                min={4}
                max={80}
                value={corridorWidth}
                onChange={(e) =>
                  change(
                    (d) => {
                      d.settings.corridorWidth = Number(e.target.value);
                    },
                    { key: 'corridor-width-default' },
                  )
                }
              />
              <span className="num">{corridorWidth}</span>
            </label>
          )}
        </div>
      )}
      {tool === 'stamp' && <StampPalette />}
    </>
  );
}
