import { defineConfig, exports } from 'cf/config'
import * as entrypoint from './src/server.ts' with { type: 'cf-worker' }

export default defineConfig({
  worker: {
    name: 'otc',
    entrypoint,
    compatibilityDate: '2026-12-17',
    domains: ['otc.devslix.com'],
    observability: { enabled: true },
    exports: {
      ChatRoom: exports.durableObject({ storage: 'sqlite' }),
    },
  },
})
