/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

// The design system: the pinned copy in designsystem/, or a working copy named by DESIGN_SYSTEM.
const designSystem = resolve(process.env.DESIGN_SYSTEM ?? 'designsystem');

export default defineConfig({
  // Relative asset paths, so the build works from any sub-path (e.g. GitHub Pages at /mapmaker/).
  base: './',
  plugins: [react()],
  resolve: { alias: { '@ds': designSystem } },
  server: { fs: { allow: [resolve('.'), designSystem] } },
  // The design system's own tests are not the app's.
  test: { exclude: ['**/node_modules/**', 'designsystem/**', 'build/**'] },
});
