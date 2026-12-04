import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  optimizeDeps: {
    exclude: ['replicad-opencascadejs']
  },
  worker: {
    format: 'es'
  },
  build: {
    target: 'esnext'
  }
});
