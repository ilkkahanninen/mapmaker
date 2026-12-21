import { useStore, type Tool } from '../store/store';
import { Icon } from './Icon';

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

/** A tool's full name. */
export const toolName = (tool: Tool) => TOOLS.find((t) => t.tool === tool)!.label;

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
