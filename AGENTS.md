# Agents

TanStack Start (React, Vite) app on a Cloudflare Worker.

- Use the TanStack skills that ship with the installed packages. List them with `pnpm dlx @tanstack/intent list` and read one with `pnpm dlx @tanstack/intent load <package>#<skill>`. Start from `@tanstack/react-start#react-start`.
- Pages and API endpoints are file routes in `src/routes/`. `src/routeTree.gen.ts` is generated; do not edit it.
- Static routes are prerendered to HTML at build time.
- Use the `cf` CLI and `cloudflare.config.ts`. Do not add Wrangler or a Wrangler config file.
- To add a Durable Object, export the class from a custom `src/server.ts` that passes other requests to `@tanstack/react-start/server-entry`, point `entrypoint` at it, and declare the class under `worker.exports`. A server route can return its WebSocket response.
- Build UI with shadcn: `pnpm dlx shadcn@latest add <component>`.
