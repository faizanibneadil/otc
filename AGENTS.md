# Agents

React SPA (Vite) in `src/`, served by a Cloudflare Worker in `worker/`.

- Use the `cf` CLI and `cloudflare.config.ts`. Do not add Wrangler or a Wrangler config file.
- `/api/*` goes to the Worker; every other unmatched path serves `index.html`.
- Build UI with shadcn: `pnpm dlx shadcn@latest add <component>`.
