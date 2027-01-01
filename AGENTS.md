# Agents

TanStack Start (React, Vite) app on a Cloudflare Worker.

- Use the TanStack skills that ship with the installed packages. List them with `pnpm dlx @tanstack/intent list` and read one with `pnpm dlx @tanstack/intent load <package>#<skill>`. Start from `@tanstack/react-start#react-start`.
- Pages and API endpoints are file routes in `src/routes/`. `src/routeTree.gen.ts` is generated; do not edit it.
- Static routes are prerendered to HTML at build time.
- Use the `cf` CLI and `cloudflare.config.ts`. Do not add Wrangler or a Wrangler config file.
- `src/server.ts` is the Worker entrypoint. To add a Durable Object, export its class there and declare it under `worker.exports` in `cloudflare.config.ts`. A server route can return its WebSocket response.
- Chat rooms live in `src/rooms/`: `ChatRoom.ts` is the Durable Object (PartyServer), `protocol.ts` has the events and limits the browser shares with it. `Lobby.ts` is the one list of open rooms, sent live to the home page; it holds only names and whether a room is private. `FloodGuard.ts` has one object per IP address and blocks those that keep flooding rooms. Never keep messages or PINs outside the room, because the room deletes itself.
- Build UI with shadcn: `pnpm dlx shadcn@latest add <component>`. Headings use `font-heading`.
- Every page route sets its own title in `head`; the root title is the 404 page's. The root adds the canonical link and the share preview; `sitemap.xml` is built from the prerendered pages.
