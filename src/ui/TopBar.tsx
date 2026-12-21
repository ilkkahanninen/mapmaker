import { useStore } from '../store/store';
import { Icon } from './Icon';

/** A button that opens one of the menus drawn by Menus. */
function MenuButton({ menu, label }: { menu: string; label: string }) {
  return (
    <button type="button" aria-haspopup="menu" aria-controls={menu} popoverTarget={menu}>
      {label} <Icon name="chevron-down" />
    </button>
  );
}

/** The design system's app header: the app's name, then the File and Edit menus and the shortcuts. */
export function AppHeader() {
  return (
    <header>
      <a href="./">Mapmaker</a>
      <div>
        <MenuButton menu="file-menu" label="File" />
        <MenuButton menu="edit-menu" label="Edit" />
        <button type="button" aria-label="Keyboard shortcuts" data-ds-tooltip data-ds-shortcuts-open data-ds-shortcut="Mod+/">
          <Icon name="keyboard" />
        </button>
      </div>
    </header>
  );
}

/** The map pane's header: the map's title, edited in place, and the view's toolbar. */
export function MapHeader({ onPrint }: { onPrint: () => void }) {
  const title = useStore((s) => s.doc.title);
  const zoom = useStore((s) => s.view.zoom);
  const snap = useStore((s) => s.snap);
  const st = useStore.getState;

  const zoomBy = (k: number) => {
    const v = st().view;
    const el = document.querySelector('.map-canvas');
    const cx = (el?.clientWidth ?? 800) / 2;
    const cy = (el?.clientHeight ?? 600) / 2;
    const z = Math.min(8, Math.max(0.1, v.zoom * k));
    st().setView({ zoom: z, x: cx - ((cx - v.x) * z) / v.zoom, y: cy - ((cy - v.y) * z) / v.zoom });
  };

  return (
    <header>
      <h1 id="map-title">
        <input
          aria-label="Map title"
          value={title}
          onChange={(e) =>
            st().change(
              (d) => {
                d.title = e.target.value;
              },
              { key: 'title' },
            )
          }
        />
      </h1>
      <div role="toolbar" aria-label="View" aria-controls="map-panel">
        <button type="button" aria-label="Zoom out" data-ds-tooltip data-ds-shortcut="-" onClick={() => zoomBy(0.8)}>
          <Icon name="minus" />
        </button>
        <span>{Math.round(zoom * 100)}%</span>
        <button type="button" aria-label="Zoom in" data-ds-tooltip data-ds-shortcut="+" onClick={() => zoomBy(1.25)}>
          <Icon name="plus" />
        </button>
        <button type="button" data-ds-tooltip="Fit the map in view" data-ds-shortcut="F" onClick={() => st().requestFit()}>
          Fit
        </button>
        <span role="separator" aria-orientation="vertical"></span>
        <button
          type="button"
          aria-pressed={snap}
          data-ds-tooltip="Snap to a 10 px grid"
          data-ds-shortcut="G"
          onClick={() => useStore.setState({ snap: !snap })}
        >
          Snap
        </button>
        <span className="spacer"></span>
        <button type="button" data-ds-shortcut="Mod+P" onClick={onPrint}>
          Print…
        </button>
      </div>
    </header>
  );
}
