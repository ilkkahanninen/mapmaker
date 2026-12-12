import { setBackground } from '../store/actions';
import { loadImageFile, pickFile } from '../store/persistence';
import { currentLevel, useStore } from '../store/store';

/**
 * Pick an image and make it the current level's background, keeping the old one's place,
 * scale and opacity. Returns an error message if the image can't be read.
 */
export async function uploadBackground(): Promise<string | null> {
  const file = await pickFile('image/*');
  if (!file) return null;
  try {
    const img = await loadImageFile(file);
    const bg = currentLevel(useStore.getState()).background;
    const keep = bg ?? { x: 0, y: 0, scale: 1, opacity: 1, locked: false };
    setBackground({ ...img, x: keep.x, y: keep.y, scale: keep.scale, opacity: keep.opacity, locked: keep.locked });
    useStore.getState().requestFit();
    return null;
  } catch {
    return 'Could not read that image. Try a JPEG or PNG.';
  }
}
