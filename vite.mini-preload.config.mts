import builtinModules from 'builtin-modules';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const __dirname = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  build: {
    lib: {
      entry: resolve(__dirname, 'src/mini-player/preload.ts'),
      formats: ['cjs'],
      fileName: () => 'mini-player-preload.cjs',
    },
    outDir: resolve(__dirname, 'dist/mini-player'),
    emptyOutDir: false,
    minify: true,
    rolldownOptions: {
      external: ['electron', ...builtinModules],
    },
  },
  resolve: {
    alias: {
      '@': resolve(__dirname, './src'),
    },
  },
});
