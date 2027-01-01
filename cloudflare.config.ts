import { bindings, defineConfig, exports } from 'cf/config'
import * as entrypoint from './src/server.ts' with { type: 'cf-worker' }

export default defineConfig({
  worker: {
    name: 'otc',
    entrypoint,
    compatibilityDate: '2026-12-17',
    domains: ['otc.devslix.com'],
    // Gives every branch its own workers.dev address. Without this, `domains` turns them off.
    previewUrls: true,
    // Room addresses carry PINs and private keys in their query string
    observability: { enabled: true, redactQueryString: true },
    env: {
      // All are per IP address. Kept loose because everyone on one WiFi or mobile network can share one.
      ROOM_CREATION_LIMIT: bindings.rateLimit({
        namespace: '1001',
        simple: { limit: 10, period: 60 },
      }),
      // Every join reads the room's history, and the free plan limits database reads per day
      JOIN_LIMIT: bindings.rateLimit({
        namespace: '1003',
        simple: { limit: 60, period: 60 },
      }),
      // Across all rooms. ChatRoom.ts has the limits inside one room, over the same 10 seconds.
      MESSAGE_LIMIT: bindings.rateLimit({
        namespace: '1002',
        simple: { limit: 50, period: 10 },
      }),
    },
    exports: {
      ChatRoom: exports.durableObject({ storage: 'sqlite' }),
      FloodGuard: exports.durableObject({ storage: 'sqlite' }),
      Lobby: exports.durableObject({ storage: 'sqlite' }),
    },
  },
})
