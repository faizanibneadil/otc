# OTC — One Time Chat

Temporary chat rooms. TanStack Start (React + Vite) and shadcn, running on Cloudflare Workers.

```sh
pnpm install
pnpm dev        # http://localhost:5173
pnpm build
pnpm typecheck
pnpm lint
pnpm test       # chat room tests, inside the Workers runtime
pnpm test:e2e   # needs a Playwright Chromium
```

- `src/routes/`: pages and API routes
- `src/rooms/`: the chat room Durable Object and its WebSocket protocol
- `cloudflare.config.ts`: Worker name, entrypoint and bindings

## Room API

- `POST /api/rooms` creates a room and returns `{ "roomId": "friday-plans" }`. The JSON body can have a `name` (up to 30 characters, random if left out) and a 6-digit `pin`, which makes the room private. The ID is the name in lower case with hyphens. Status `409` means that an open room has the name, `400` that the name or PIN is not valid.
- `GET /api/rooms` is a WebSocket with the list of open rooms (the newest 50), sent again on every change. One IP address can create about 10 rooms per minute, then gets status `429`.
- `GET /api/rooms/:roomId` is the room's WebSocket. Events are JSON, typed in `src/rooms/protocol.ts`. A private room also needs `?pin=`, or it closes the socket with code `4401`, and with `4429` after too many wrong PINs (4 different ones with one `_pk` or 12 from one IP address, then a wait of 10 minutes, whose milliseconds are the close reason; 1000 in total, then nobody new gets in). Pass a random private `?_pk=` to keep the same `senderId`, and get back in without the PIN, after a refresh (at most 256 bytes, longer gets status `400`). One IP address can join about 60 times per minute, then gets status `429`. Browsers hide that status from scripts, so reconnect with growing delays.
- One sender can send 10 messages in 10 seconds, one IP address 50 across all rooms, and a whole room 100. A message over the limit is not saved or shown to anyone; its sender gets a `rate-limited` event with the text and how long to wait.
- Anything that is not a valid event counts as a message too. Going over the limit with one closes the socket with code `4008`. After 3 of those closes, each within 10 minutes of the one before, the IP address cannot join any room until 10 minutes after the last one: sockets close with code `4403`, and the close reason is the milliseconds to wait. Valid messages that are sent too fast never lead to this. A script that ignores the close and sends 1000 more makes the room restart, the only way to cut it off: everyone's socket closes with `1006`, and reconnecting brings the history back.
- A voice message (up to 60 seconds) counts as five messages. The room passes its audio on to the connected people and never stores it, so the history only shows that there was one.
- A room deletes itself when the last person leaves (close code `4000`), 1 minute after the last connection is lost in any other way, 5 minutes after its last message (or its creation), and always 1 hour after creation. Sockets then close with code `4404`, which is also what an unknown room ID gets. A room can have 500 messages, voice messages included. The next one is not saved: everyone inside gets a `full` event, and the room ends.

## Deploy

Cloudflare Workers Builds deploys every push to `main` to https://otc.devslix.com. Its settings live in the Cloudflare dashboard, not in this repo:

- Build command: `npx cf build`
- Deploy command: `npx cf deploy --prebuilt`
- Preview command: `npx cf previews deploy`

Every other branch gets a preview at its own `workers.dev` address, which Cloudflare posts as a comment on the pull request. Preview addresses are public. Each preview has its own rooms, separate from the live site and from other previews. The rate limits in `cloudflare.config.ts` are shared with the live site.
