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

## Deploy

Cloudflare Workers Builds deploys every push to `main` to https://otc.devslix.com. Its settings live in the Cloudflare dashboard, not in this repo:

- Build command: `npx cf build`
- Deploy command: `npx cf deploy --prebuilt`
- Preview command: `npx cf previews deploy`
