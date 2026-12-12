import { createEmptyDoc } from '../model/types';
import { exportJson, importJson, pickFile } from '../store/persistence';
import { useStore } from '../store/store';

const st = useStore.getState;

export function newMap() {
  if (!confirm('Start a new map? The current map can be brought back with Undo.')) return;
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
    alert(err instanceof Error ? err.message : 'Could not open that file.');
  }
}

export function saveMap() {
  exportJson(st().doc);
}
