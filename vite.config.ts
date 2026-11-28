import { defineConfig } from 'vite';

const extraHosts = (process.env.PREVIEW_ALLOWED_HOSTS ?? '')
  .split(',')
  .map((host) => host.trim())
  .filter(Boolean);

export default defineConfig({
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
