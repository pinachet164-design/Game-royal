import { defineConfig } from 'vite';

const extraHosts = (process.env.PREVIEW_ALLOWED_HOSTS ?? '')
  .split(',')
  .map((host) => host.trim())
  .filter(Boolean);

export default defineConfig({
  // исходники живут в src, а корень репозитория занят готовой сборкой для GitHub Pages
  root: 'src',
  // относительные пути к ассетам: сборка работает и в корне, и в подпапке GitHub Pages
  base: './',
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    rollupOptions: {
      output: {
        // стабильные имена без хеша: корень репозитория не засоряется старыми файлами
        entryFileNames: 'assets/app.js',
        chunkFileNames: 'assets/[name].js',
        assetFileNames: 'assets/[name][extname]',
      },
    },
  },
  server: {
    host: '0.0.0.0',
    port: 3000,
    strictPort: true,
    ...(extraHosts.length > 0 ? { allowedHosts: extraHosts } : {}),
  },
  preview: {
    host: '0.0.0.0',
    port: 3000,
  },
});
