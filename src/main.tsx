// The design system: tokens, the accent, its fonts and components, then the app's own stylesheet.
import '@ds/dist/tokens.css';
import '@ds/dist/accents/cream.css';
import '@ds/fonts/fonts.css';
import '@ds/dist/components.css';
import './app.css';
import '@ds/components/all.js';
// The map and the print keep their own type.
import '@fontsource/courier-prime/400.css';
import '@fontsource/courier-prime/700.css';
import '@fontsource-variable/fraunces';
import '@fontsource/barlow-condensed/500.css';
import '@fontsource/barlow-condensed/600.css';
import './print.css';
// The old stylesheet, for the regions not moved yet, as a file of its own.
import oldStyles from './old-ui.css?url';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { restore, startAutosave } from './store/persistence';
import { useStore } from './store/store';

document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: oldStyles }));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

if (import.meta.env.MODE === 'visual') {
  // The visual tests' build: every load starts from the same map, and nothing is saved.
  const { VISUAL_FIXTURE } = await import('./visual/fixture');
  useStore.getState().replaceDoc(structuredClone(VISUAL_FIXTURE), false);
  useStore.setState({ ready: true });
  useStore.getState().requestFit();
} else {
  startAutosave();
  void restore();
}

if (import.meta.env.DEV || import.meta.env.MODE === 'visual') {
  // Handy for poking at the state from the devtools console and for scripted tests.
  (window as unknown as { mapmaker: unknown }).mapmaker = useStore;
}
