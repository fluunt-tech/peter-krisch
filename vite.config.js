import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
  base: '/',
  build: {
    rollupOptions: {
      input: {
        german: fileURLToPath(new URL('./index.html', import.meta.url)),
        english: fileURLToPath(new URL('./en/index.html', import.meta.url)),
      },
    },
  },
});
