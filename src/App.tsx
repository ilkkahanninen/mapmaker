import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { MapCanvas } from './canvas/MapCanvas';
import { PrintView } from './print/PrintView';
import { currentLevel, useStore } from './store/store';
import { Menus } from './ui/Menus';
import { Inspector } from './ui/Inspector';
import { LevelTabs, levelTabId } from './ui/LevelTabs';
import { StatusLine } from './ui/StatusLine';
import { ToolOptions, ToolRail } from './ui/Toolbar';
import { AppHeader, MapHeader } from './ui/TopBar';

export function App() {
  const doc = useStore((s) => s.doc);
  const levelId = useStore((s) => currentLevel(s).id);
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
      {/* The design system's tool shell. "editor" is the app's own name for it: the print hides it. */}
      <div className="shell tool editor">
        <a href="#main">Skip to content</a>
        <AppHeader />
        <main id="main" tabIndex={-1}>
          <div className="panes flush">
            <section id="map-pane" aria-labelledby="map-title" data-ds-shortcut-scope>
              <MapHeader onPrint={print} />
              <LevelTabs />
              <div role="tabpanel" id="map-panel" aria-labelledby={levelTabId(levelId)} className="flush">
                <ToolRail />
                {/* Not moved to the design system yet: the old stylesheet styles it, and the system stays out. */}
                <div className="old-ui" data-ds-off>
                  <div className="canvas-wrap">
                    <MapCanvas />
                    <ToolOptions />
                  </div>
                </div>
              </div>
            </section>
            <aside id="inspector" aria-label="Inspector">
              <div className="old-ui" data-ds-off>
                <Inspector />
              </div>
            </aside>
          </div>
        </main>
        <StatusLine />
      </div>
      <Menus />
      {printing && <PrintView doc={doc} />}
    </>
  );
}
