import { defineConfig } from 'cf/config'

import * as entrypoint from './worker/index.ts' with { type: 'cf-worker' }

export default defineConfig({
  worker: {
    name: 'otc',
    entrypoint,
    compatibilityDate: '2026-12-17',
    observability: { enabled: true },
    assets: {
      notFoundHandling: 'single-page-application',
      runWorkerFirst: ['/api/*'],
    },
  },
})
