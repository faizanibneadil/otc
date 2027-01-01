// Shows a page of our own when a page is opened without internet. It stores nothing else:
// messages and rooms must never be kept on the device.
const offlinePage = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>You're offline | OTC</title>
    <style>
      body { min-height: 100svh; margin: 0; padding: 1.5rem; box-sizing: border-box; display: grid; place-content: center; justify-items: center; text-align: center; background: #c10007; color: #fff; font-family: system-ui, sans-serif; line-height: 1.5; }
      h1 { margin: 0; font-size: 2rem; }
      p { margin: 0.75rem 0 1.5rem; max-width: 40ch; }
      button { min-height: 3rem; padding: 0 1.5rem; border: 0; border-radius: 0.65rem; background: #fff; color: #1c1917; font: 500 1rem system-ui, sans-serif; }
      button:focus-visible { outline: 3px solid #fff; outline-offset: 3px; }
    </style>
  </head>
  <body>
    <main>
      <h1>You're offline</h1>
      <p>OTC needs the internet to open a chat room. Check your connection and try again.</p>
      <button onclick="location.reload()">Try again</button>
    </main>
    <script>addEventListener('online', () => location.reload())</script>
  </body>
</html>`

self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate') return
  event.respondWith(
    fetch(event.request).catch(
      () =>
        new Response(offlinePage, {
          status: 503,
          headers: { 'Content-Type': 'text/html; charset=utf-8' },
        }),
    ),
  )
})
