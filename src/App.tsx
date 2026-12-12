import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { MapCanvas } from './canvas/MapCanvas';
import { PrintView } from './print/PrintView';
import { useStore } from './store/store';
import { ContextMenu } from './ui/ContextMenu';
import { Inspector } from './ui/Inspector';
import { LevelTabs } from './ui/LevelTabs';
import { ToolOptions, Toolbar } from './ui/Toolbar';
import { TopBar } from './ui/TopBar';

export function App() {
  const doc = useStore((s) => s.doc);
  const [printing, setPrinting] = useState(false);

  // The print view is only mounted while printing, so the map isn't rendered twice while editing.
  // flushSync makes it render before the browser lays out the page for print (also for ⌘P).
  useEffect(() => {
    const before = () => flushSync(() => setPrinting(true));
    const after = () => setPrinting(false);
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => {
      window.removeEventListener('beforeprint', before);
      window.removeEventListener('afterprint', after);
    };
  }, []);

  useEffect(() => {
    document.title = doc.title ? `${doc.title} – Mapmaker` : 'Mapmaker';
  }, [doc.title]);

  const print = () => {
    flushSync(() => setPrinting(true));
    window.print();
  };

  return (
    <>
      <div className="app">
        <TopBar onPrint={print} />
        <div className="main">
          <Toolbar />
          <div className="canvas-wrap">
            <MapCanvas />
            <ToolOptions />
            <LevelTabs />
          </div>
          <Inspector />
        </div>
      </div>
      <ContextMenu />
      {printing && <PrintView doc={doc} />}
    </>
  );
}
