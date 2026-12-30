# OTC — One Time Chat

Temporary chat rooms. React + Vite + shadcn, running on Cloudflare Workers.

```sh
pnpm install
pnpm dev        # http://localhost:5173
pnpm build
pnpm typecheck
pnpm lint
pnpm test:e2e   # needs a Playwright Chromium
```

- `src/`: the React app
- `worker/`: the Worker, which handles `/api/*`
- `cloudflare.config.ts`: Worker name, routing and bindings
