import { defineConfig } from 'cf/config'

export default defineConfig({
  worker: {
    name: 'otc',
    entrypoint: '@tanstack/react-start/server-entry',
    compatibilityDate: '2026-12-17',
    domains: ['otc.devslix.com'],
    observability: { enabled: true },
  },
})
