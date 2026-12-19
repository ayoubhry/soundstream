import builtinModules from 'builtin-modules';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const __dirname = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  build: {
    lib: {
      entry: resolve(__dirname, 'src/app/preload.ts'),
      formats: ['cjs'],
      fileName: () => 'app-preload.cjs',
    },
    outDir: resolve(__dirname, 'dist/app'),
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
