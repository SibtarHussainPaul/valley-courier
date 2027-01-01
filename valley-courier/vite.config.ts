import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    host: '::',
    port: 5173,
    strictPort: true,
  },
  build: {
    target: 'es2022',
  },
});
