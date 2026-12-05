import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Renderer bundle. Electron loads it from file://, so asset paths are relative.
export default defineConfig({
  root: 'src/renderer',
  base: './',
  plugins: [react()],
  build: {
    outDir: '../../dist/renderer',
    emptyOutDir: true,
  },
});
