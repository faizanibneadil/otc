import { createRootRoute, HeadContent, Link, Outlet, Scripts } from '@tanstack/react-router'
import globalsCss from '@/styles/globals.css?url'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      // Pages set their own title, so this one is left for the 404 page
      { title: 'Page not found | OTC' },
      {
        name: 'description',
        content:
          'Create a temporary chat room, share its ID and talk. No sign-up. The room closes after five minutes without a message.',
      },
    ],
    links: [
      { rel: 'stylesheet', href: globalsCss },
      { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
    ],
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
