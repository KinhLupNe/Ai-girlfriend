import { defineConfig } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        index: path.resolve(__dirname, 'index.html'),
        settings: path.resolve(__dirname, 'settings.html'),
        chat: path.resolve(__dirname, 'chat.html'),
        hud: path.resolve(__dirname, 'hud.html'),
        trace: path.resolve(__dirname, 'trace.html')
      }
    }
  }
});
