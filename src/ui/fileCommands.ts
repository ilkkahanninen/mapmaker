import { confirmDialog } from '@ds/components/dialog.js';
import { announce } from '@ds/components/status.js';
import { createEmptyDoc } from '../model/types';
import { exportJson, importJson, pickFile } from '../store/persistence';
import { useStore } from '../store/store';

const st = useStore.getState;

export async function newMap() {
  const ok = await confirmDialog({
    title: 'Start a new map?',
    body: `${st().doc.title || 'This map'} is replaced by an empty map. Undo brings it back until the page is reloaded.`,
    confirm: 'Start new map',
    cancel: 'Keep this map',
  });
  if (!ok) return;
  st().replaceDoc(createEmptyDoc(), true);
  st().requestFit();
}

export async function openMap() {
  const file = await pickFile('.json,application/json');
  if (!file) return;
  try {
    st().replaceDoc(await importJson(file), true);
    st().requestFit();
  } catch (err) {
    announce(err instanceof Error ? err.message : 'Could not open that file.', { level: 'alert', tone: 'danger' });
  }
}

export function saveMap() {
  exportJson(st().doc);
}
