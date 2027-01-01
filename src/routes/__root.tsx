import { createRootRoute, HeadContent, Link, Outlet, Scripts } from '@tanstack/react-router'
import { SITE_URL } from '@/lib/site'
import globalsCss from '@/styles/globals.css?url'

// Inline, because the browser can offer the install before the app's own JavaScript has loaded.
// InstallBubble.tsx uses the saved event.
const installScript = `
addEventListener('beforeinstallprompt', (event) => { event.preventDefault(); window.installPrompt = event })
addEventListener('appinstalled', () => { window.installPrompt = undefined })
navigator.serviceWorker?.register('/sw.js').catch(console.error)
`

export const Route = createRootRoute({
  head: ({ matches }) => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      // Pages set their own title, so this one is left for the 404 page
      { title: 'Page not found | OTC' },
      {
        name: 'description',
        content:
          'Create a temporary chat room, share its name and talk. No sign-up. The room closes after five minutes without a message.',
      },
      // The preview card when a link to the site or to a room is shared
      { property: 'og:site_name', content: 'One Time Chat' },
      { property: 'og:type', content: 'website' },
      { property: 'og:image', content: `${SITE_URL}/og.png` },
      { property: 'og:image:width', content: '1200' },
      { property: 'og:image:height', content: '630' },
      { property: 'og:image:alt', content: 'OTC: temporary chat rooms, no sign-up' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
    links: [
      { rel: 'canonical', href: SITE_URL + matches.at(-1)!.pathname },
      { rel: 'stylesheet', href: globalsCss },
      { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
      { rel: 'apple-touch-icon', href: '/icon-192.png' },
      { rel: 'manifest', href: '/manifest.webmanifest' },
    ],
    scripts: [{ children: installScript }],
  }),
  component: RootDocument,
  notFoundComponent: NotFound,
})

function RootDocument() {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        <Outlet />
        <Scripts />
      </body>
    </html>
  )
}

function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="text-2xl font-semibold tracking-tight">Page not found</h1>
      <Link to="/" className="text-sm text-primary underline underline-offset-4">
        Go home
      </Link>
    </main>
  )
}
