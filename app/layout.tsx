import type { Metadata } from 'next'
import Link from 'next/link'
import { Analytics } from '@vercel/analytics/next'
import Nav from '@/components/Nav'
import PinMode from '@/components/PinMode'
import { isAdmin } from '@/lib/adminAuth'
import './globals.css'

export const metadata: Metadata = {
  title: 'Samalytics | MLB Engine',
  description: 'ELO ratings, playoff odds, and predictions for every MLB team.',
  icons: {
    icon: [{ url: '/logo-mark.svg', type: 'image/svg+xml' }, { url: '/favicon.png', sizes: '64x64', type: 'image/png' }],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const admin = await isAdmin()
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `
          (function() {
            try {
              var theme = localStorage.getItem('theme');
              if (theme === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
            } catch(e) {}
          })();
        `}} />
      </head>
      <body style={{ backgroundColor: 'var(--color-bg)', color: 'var(--color-text)' }}>
        <Nav />
        {admin && <PinMode />}
        <main className="max-w-screen-xl mx-auto px-3 sm:px-4 py-4 sm:py-6 overflow-x-hidden">{children}</main>
        <footer className="max-w-screen-xl mx-auto px-4 py-6 caps" style={{ borderTop: '2px solid var(--color-border)' }}>
          <Link href="/photo-credits" className="hover:underline">Photo credits</Link>
        </footer>
        <Analytics />
      </body>
    </html>
  )
}
