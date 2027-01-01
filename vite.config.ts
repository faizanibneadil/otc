import { cloudflare } from '@cloudflare/vite-plugin'
import tailwindcss from '@tailwindcss/vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { SITE_URL } from './src/lib/site.ts'

export default defineConfig({
  resolve: { tsconfigPaths: true },
  plugins: [
    cloudflare({ viteEnvironment: { name: 'ssr' } }),
    // must come before react()
    // sitemap.xml lists the prerendered pages, so rooms never get into it
    // autoSubfolderIndex would make /terms redirect to /terms/, away from the address in the sitemap
    tanstackStart({
      prerender: { enabled: true, autoSubfolderIndex: false },
      sitemap: { host: SITE_URL },
      // noindex, so it does not belong in the sitemap
      pages: [{ path: '/create', sitemap: { exclude: true } }],
    }),
    react(),
    tailwindcss(),
  ],
})
