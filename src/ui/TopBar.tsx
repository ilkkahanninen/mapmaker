import { useState } from 'react';
import { createEmptyDoc } from '../model/types';
import { exportJson, importJson, pickFile } from '../store/persistence';
import { useStore } from '../store/store';

export function TopBar({ onPrint }: { onPrint: () => void }) {
  const title = useStore((s) => s.doc.title);
  const canUndo = useStore((s) => s.past.length > 0);
  const canRedo = useStore((s) => s.future.length > 0);
  const zoom = useStore((s) => s.view.zoom);
  const snap = useStore((s) => s.snap);
  const [error, setError] = useState<string | null>(null);
  const st = useStore.getState;

  const newMap = () => {
    if (!confirm('Start a new map? The current map can be brought back with Undo.')) return;
    st().replaceDoc(createEmptyDoc(), true);
    st().requestFit();
  };

  const open = async () => {
    const file = await pickFile('.json,application/json');
    if (!file) return;
    try {
      setError(null);
      st().replaceDoc(await importJson(file), true);
      st().requestFit();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open that file.');
    }
  };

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
      <div className="group">
        <button onClick={newMap}>New</button>
        <button onClick={open}>Open…</button>
        <button onClick={() => exportJson(st().doc)} title="Download the map as a .json file">
          Save
        </button>
      </div>
      <div className="group">
        <button className="icon" onClick={() => st().undo()} disabled={!canUndo} title="Undo (⌘Z)" aria-label="Undo">
          <svg width={16} height={16} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
            <path d="M5.5 3.5 L2.5 6.5 L5.5 9.5 M2.5 6.5 H10 a3.5 3.5 0 0 1 0 7 H7" />
          </svg>
        </button>
        <button className="icon" onClick={() => st().redo()} disabled={!canRedo} title="Redo (⇧⌘Z)" aria-label="Redo">
          <svg width={16} height={16} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
            <path d="M10.5 3.5 L13.5 6.5 L10.5 9.5 M13.5 6.5 H6 a3.5 3.5 0 0 0 0 7 H9" />
          </svg>
        </button>
      </div>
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
      {error && <span className="error small">{error}</span>}
      <div className="spacer" />
      <button className="primary" onClick={onPrint}>
        Print…
      </button>
    </header>
  );
}
