import type { Metadata } from 'next'
import '@fontsource-variable/inter'
import '@fontsource-variable/space-grotesk'
import '@fontsource/ibm-plex-mono/latin-500.css'
import '@fontsource/barlow-condensed/latin-700.css'
import '@fontsource-variable/noto-sans-sinhala'
import '@fontsource-variable/noto-sans-tamil'
import './globals.css'
import './midnight.css'
import './locale.css'
import './cinema.css'
export const metadata: Metadata = {
  icons: { icon: '/icon.svg' },
  title: 'VELORA · Cinema & tickets',
  description:
    'Discover films, compare showtimes and book seats together in Sri Lanka. An interactive cinema demo.',
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{document.documentElement.dataset.theme=localStorage.getItem('velora-theme')||'dark'}catch{}",
          }}
        />
      </head>
      <body>{children}</body>
    </html>
  )
}
