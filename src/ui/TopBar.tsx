import { useStore } from '../store/store';
import { closeContextMenu, openContextMenu } from './ContextMenu';

type MenuKind = 'file' | 'edit';

/** A top bar dropdown: click to open or close; while one is open, hovering another switches to it. */
function MenuBarButton({ kind, label }: { kind: MenuKind; label: string }) {
  const openKind = useStore((s) => {
    const k = s.contextMenu?.target.kind;
    return k === 'file' || k === 'edit' ? k : null;
  });
  const open = openKind === kind;
  const show = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    openContextMenu(r.left, r.bottom + 4, { kind });
  };
  return (
    <button
      className={`menubar-button${open ? ' open' : ''}`}
      data-menu-owner={kind}
      aria-haspopup="menu"
      aria-expanded={open}
      onClick={(e) => (open ? closeContextMenu() : show(e.currentTarget))}
      onPointerEnter={(e) => openKind && !open && show(e.currentTarget)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          show(e.currentTarget);
        }
      }}
    >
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
        <MenuBarButton kind="file" label="File" />
        <MenuBarButton kind="edit" label="Edit" />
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
