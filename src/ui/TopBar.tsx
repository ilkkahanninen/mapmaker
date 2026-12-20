import { useStore } from '../store/store';

/** A button that opens one of the menus drawn by Menus. */
function MenuBarButton({ menu, label }: { menu: string; label: string }) {
  return (
    <button className="menubar-button" type="button" aria-haspopup="menu" aria-controls={menu} aria-expanded="false" popoverTarget={menu}>
      {label}
    </button>
  );
}

export function TopBar({ onPrint }: { onPrint: () => void }) {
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
    <header className="topbar">
      <div className="brand">Mapmaker</div>
      <input
        className="title-input"
        value={title}
        aria-label="Map title"
        onChange={(e) =>
          st().change(
            (d) => {
              d.title = e.target.value;
            },
            { key: 'title' },
          )
        }
      />
      <nav className="menubar" aria-label="Menus">
        <MenuBarButton menu="file-menu" label="File" />
        <MenuBarButton menu="edit-menu" label="Edit" />
      </nav>
      <div className="group">
        <button onClick={() => zoomBy(0.8)} title="Zoom out (−)">
          −
        </button>
        <span className="zoom">{Math.round(zoom * 100)}%</span>
        <button onClick={() => zoomBy(1.25)} title="Zoom in (+)">
          +
        </button>
        <button onClick={() => st().requestFit()} title="Fit the map in view (F)">
          Fit
        </button>
        <button
          className={snap ? 'active' : ''}
          aria-pressed={snap}
          onClick={() => useStore.setState({ snap: !snap })}
          title="Snap to a 10 px grid (G)"
        >
          Snap
        </button>
      </div>
      <div className="spacer" />
      <button className="primary" onClick={onPrint}>
        Print…
      </button>
    </header>
  );
}
