import { defineConfig, type Plugin } from 'vite'
import { configDefaults } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'
import { readFileSync } from 'node:fs'
import { SEO_PAGES } from './src/seo/pages'
import { expandTables } from './src/seo/tables'

// App version, read from package.json at build time and injected as a global so
// the UI always shows the real release version (no manual constant to forget,
// and independent of the native versionName).
const pkgVersion = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf-8')).version

/**
 * Static public pages (src/seo/pages.ts): extra HTML entries next to the SPA.
 * `<!-- seo:header -->`-style markers pull in src/seo/partials/*.html, table
 * markers are filled from src/seo/law.ts, and the current page's menu link gets
 * aria-current — all at build time, so the pages need no JavaScript to read.
 */
function seoPages(): Plugin {
  const partial = (name: string) => readFileSync(new URL(`./src/seo/partials/${name}.html`, import.meta.url), 'utf-8')
  return {
    name: 'shiftella-seo-pages',
    transformIndexHtml: {
      order: 'pre',
      handler(html, ctx) {
        if (!html.includes('<!-- seo:')) return html
        const page = ctx.path.replace(/index\.html$/, '')
        return expandTables(html.replace(/<!--\s*seo:(header|footer|cta)\s*-->/g, (_, n: string) => partial(n)))
          .replaceAll(`href="${page}" class="seo-nav-link`, `href="${page}" aria-current="page" class="seo-nav-link`)
      },
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(pkgVersion),
  },
  plugins: [
    react(),
    tailwindcss(),
    seoPages(),
  ],
  build: {
    rollupOptions: {
      input: {
        index: path.resolve(__dirname, 'index.html'),
        ...Object.fromEntries(SEO_PAGES.map((p) => [p.file.replace(/\.html$/, '').replace(/\//g, '-'), path.resolve(__dirname, p.file)])),
      },
      output: {
        // Split big, rarely-changing vendor libs into their own cacheable
        // chunks instead of one ~800 KB app bundle. (jsPDF / xlsx / html2canvas
        // already code-split via the on-demand export module.) Icons are NOT
        // pinned to one chunk: left to Rollup, each page ships only the icons it
        // uses, so the landing page doesn't download the whole app's icon set.
        manualChunks: {
          'react-vendor': ['react', 'react-dom', 'react-router-dom'],
          'query-vendor': ['@tanstack/react-query'],
          'supabase-vendor': ['@supabase/supabase-js'],
          'motion-vendor': ['framer-motion'],
        },
      },
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@app': path.resolve(__dirname, './src/app'),
      '@features': path.resolve(__dirname, './src/features'),
      '@shared': path.resolve(__dirname, './src/shared'),
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    // Agent worktrees live under .claude/ — never pick up their tests. e2e/ is Playwright's.
    exclude: [...configDefaults.exclude, '.claude/**', 'marketing/**', 'e2e/**'],
  },
})
