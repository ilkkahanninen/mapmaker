import '@fontsource/courier-prime/400.css';
import '@fontsource/courier-prime/700.css';
import '@fontsource-variable/fraunces';
import '@fontsource/barlow-condensed/500.css';
import '@fontsource/barlow-condensed/600.css';
import './styles.css';
import './print.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { restore, startAutosave } from './store/persistence';
import { useStore } from './store/store';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

startAutosave();
void restore();

if (import.meta.env.DEV) {
  // Handy for poking at the state from the devtools console and for scripted tests.
  (window as unknown as { mapmaker: unknown }).mapmaker = useStore;
}
