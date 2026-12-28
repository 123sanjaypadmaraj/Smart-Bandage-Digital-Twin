/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// `npm run preview` serves the same headers Vercel will, so a policy that breaks the page shows up locally
const rules = JSON.parse(readFileSync('vercel.json', 'utf8')).headers as { source: string; headers: { key: string; value: string }[] }[];
const headers = Object.fromEntries(rules.find((r) => r.source === '/(.*)')!.headers.map((h) => [h.key, h.value]));

// social previews need an absolute image address; Vercel provides the domain at build time
const site = process.env.VERCEL_PROJECT_PRODUCTION_URL;

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'social-image',
      transformIndexHtml: () => (site ? [
        { tag: 'meta', attrs: { property: 'og:image', content: `https://${site}/preview.jpg` }, injectTo: 'head' as const },
        { tag: 'meta', attrs: { name: 'twitter:card', content: 'summary_large_image' }, injectTo: 'head' as const },
      ] : []),
    },
  ],
  build: {
    chunkSizeWarningLimit: 700,
    rollupOptions: { output: { manualChunks: { three: ['three'], react: ['react', 'react-dom'] } } },
  },
  preview: { headers },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});
