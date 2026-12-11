import { get, set } from 'idb-keyval';
import { DEFAULT_SETTINGS, STAMP_KINDS, type MapDoc } from '../model/types';
import { useStore } from './store';

const KEY = 'mapmaker:doc';
const MAX_IMAGE_EDGE = 3000;

/** Validate a parsed document and fill in anything missing. Throws on garbage. */
export function normalizeDoc(raw: unknown): MapDoc {
  if (!raw || typeof raw !== 'object') throw new Error('Not a map file.');
  const d = raw as Partial<MapDoc>;
  if (d.version !== 1) throw new Error('Unsupported map file version.');
  const arr = <T,>(v: T[] | undefined): T[] => (Array.isArray(v) ? v : []);
  return {
    version: 1,
    title: typeof d.title === 'string' ? d.title : 'Untitled Map',
    intro: typeof d.intro === 'string' ? d.intro : '',
    rooms: arr(d.rooms),
    corridors: arr(d.corridors),
    scribbles: arr(d.scribbles),
    stamps: arr(d.stamps).filter((s) => (STAMP_KINDS as readonly string[]).includes(s.kind)),
    background: d.background ?? null,
    settings: { ...DEFAULT_SETTINGS, ...(d.settings ?? {}) },
  };
}

export async function restore() {
  try {
    const saved = await get(KEY);
    if (saved) useStore.getState().replaceDoc(normalizeDoc(saved), false);
  } catch (err) {
    console.error('Could not restore the autosaved map', err);
  } finally {
    useStore.setState({ ready: true });
    useStore.getState().requestFit();
  }
}

export function startAutosave() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let last = useStore.getState().doc;
  const flush = () => {
    clearTimeout(timer);
    timer = undefined;
    set(KEY, useStore.getState().doc).catch((err) => console.error('Autosave failed', err));
  };
  useStore.subscribe((s) => {
    if (!s.ready || s.doc === last) return;
    last = s.doc;
    clearTimeout(timer);
    timer = setTimeout(flush, 500);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && timer) flush();
  });
}

function slug(s: string) {
  return (
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'map'
  );
}

export function exportJson(doc: MapDoc) {
  const blob = new Blob([JSON.stringify(doc)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slug(doc.title)}.mapmaker.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function importJson(file: File): Promise<MapDoc> {
  return normalizeDoc(JSON.parse(await file.text()));
}

/** Pick a file with a temporary <input type=file>. */
export function pickFile(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.oncancel = () => resolve(null);
    input.click();
  });
}

/** Decode an image, scale it down if huge, and return it as a data URL. */
export async function loadImageFile(file: File): Promise<{ dataUrl: string; width: number; height: number }> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, MAX_IMAGE_EDGE / Math.max(img.naturalWidth, img.naturalHeight));
    const width = Math.round(img.naturalWidth * k);
    const height = Math.round(img.naturalHeight * k);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d')!.drawImage(img, 0, 0, width, height);
    const png = file.type === 'image/png' || file.type === 'image/webp' || file.type === 'image/gif';
    const dataUrl = png ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.9);
    return { dataUrl, width, height };
  } finally {
    URL.revokeObjectURL(url);
  }
}
