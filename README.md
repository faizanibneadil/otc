# OTC — One Time Chat

Temporary chat rooms. TanStack Start (React + Vite) and shadcn, running on Cloudflare Workers.

```sh
pnpm install
pnpm dev        # http://localhost:5173
pnpm build
pnpm typecheck
pnpm lint
pnpm test:e2e   # needs a Playwright Chromium
```

- `src/routes/`: pages and API routes
- `cloudflare.config.ts`: Worker name, entrypoint and bindings
