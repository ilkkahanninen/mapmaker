import { STAMP_KINDS } from '../model/types';
import { STAMPS } from '../stamps/library';
import { currentLevel, useStore, type Tool } from '../store/store';
import { TOOL_ICONS } from './icons';

const TOOLS: { tool: Tool; label: string; key: string }[] = [
  { tool: 'select', label: 'Select', key: 'V' },
  { tool: 'rect', label: 'Rectangle room', key: 'R' },
  { tool: 'polygon', label: 'Polygon room', key: 'P' },
  { tool: 'corridor', label: 'Corridor', key: 'C' },
  { tool: 'pen', label: 'Pen', key: 'D' },
  { tool: 'stamp', label: 'Objects', key: 'S' },
  { tool: 'background', label: 'Background image', key: 'B' },
];

export function Toolbar() {
  const tool = useStore((s) => s.tool);
  const setTool = useStore((s) => s.setTool);
  return (
    <nav className="toolbar" aria-label="Tools">
      {TOOLS.map((t) => (
        <button
          key={t.tool}
          className={`tool-btn ${tool === t.tool ? 'active' : ''}`}
          title={`${t.label} (${t.key})`}
          aria-label={t.label}
          aria-pressed={tool === t.tool}
          onClick={() => setTool(t.tool)}
        >
          {TOOL_ICONS[t.tool]}
          <span className="tool-key">{t.key}</span>
        </button>
      ))}
    </nav>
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

const HINTS: Record<Tool, string> = {
  select: 'Click to select · drag to move · drag empty space to pan · Del deletes · ⌘D duplicates',
  rect: 'Drag to draw a room',
  polygon: 'Click to add corners · click the first corner, double-click or press Enter to finish · Esc cancels',
  corridor: 'Drag from one room to another',
  pen: 'Draw freehand ink',
  stamp: 'Click to place the chosen object · drag the rotate handle in Select mode to turn it',
  background: 'Drag to move the image · scroll to scale it',
};

export function ToolOptions() {
  const tool = useStore((s) => s.tool);
  const penSize = useStore((s) => s.penSize);
  const penColor = useStore((s) => s.penColor);
  const inkColor = useStore((s) => s.doc.settings.inkColor);
  const corridorWidth = useStore((s) => s.doc.settings.corridorWidth);
  const bg = useStore((s) => currentLevel(s).background);
  const change = useStore((s) => s.change);

  let hint = HINTS[tool];
  if (tool === 'background') {
    if (!bg) hint = 'This level has no background yet: upload an image in the Level panel on the right';
    else if (bg.locked) hint = 'The background is locked: unlock it in the Level panel to move it';
  }

  return (
    <>
      <div className="tool-options floating">
        <span className="hint">{hint}</span>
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
      {tool === 'stamp' && <StampPalette />}
    </>
  );
}
