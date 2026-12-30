import { cloudflareTest } from '@cloudflare/vitest-plugin'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import { defineConfig } from 'vitest/config'

// Runs the tests inside the Workers runtime, against the real src/server.ts
export default defineConfig({
  resolve: { tsconfigPaths: true },
  plugins: [cloudflareTest({ config: true }), tanstackStart()],
  test: { include: ['tests/rooms/**/*.spec.ts'] },
})
