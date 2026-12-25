import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/** The whole product runs in the page: the model, the slip reader and the season engine. */
export default defineConfig({
  plugins: [react()],
  server: { port: 5180, host: true },
  build: { outDir: '../dist', emptyOutDir: true, target: 'es2022' },
  optimizeDeps: { exclude: ['onnxruntime-web'] },
});
