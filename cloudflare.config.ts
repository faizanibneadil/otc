import { bindings, defineConfig, exports } from 'cf/config'
import * as entrypoint from './src/server.ts' with { type: 'cf-worker' }

export default defineConfig({
  worker: {
    name: 'otc',
    entrypoint,
    compatibilityDate: '2026-12-17',
    domains: ['otc.devslix.com'],
    observability: { enabled: true },
    env: {
      // Per IP address. Kept loose because everyone on one WiFi or mobile network can share an address.
      ROOM_CREATION_LIMIT: bindings.rateLimit({
        namespace: '1001',
        simple: { limit: 10, period: 60 },
      }),
    },
    exports: {
      ChatRoom: exports.durableObject({ storage: 'sqlite' }),
    },
  },
})
