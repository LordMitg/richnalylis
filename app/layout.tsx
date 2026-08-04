import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { AuthProvider } from '@/lib/auth-context'
import { WebSocketProvider } from '@/lib/websocket-context'
import './globals.css'

export const metadata: Metadata = {
  title: 'Trading Terminal - Platform de Trading Quantitativo',
  description: 'Platform enterprise de trading quantitativo com análise de risco, alertas inteligentes e integração Telegram',
  generator: 'v0.app',
  icons: {
    icon: [
      {
        url: '/icon-light-32x32.png',
        media: '(prefers-color-scheme: light)',
      },
      {
        url: '/icon-dark-32x32.png',
        media: '(prefers-color-scheme: dark)',
      },
      {
        url: '/icon.svg',
        type: 'image/svg+xml',
      },
    ],
    apple: '/apple-icon.png',
  },
}

// O terminal tem uma única aparência: as telas usam superfícies escuras fixas.
// Declarar `dark` aqui evita que os tokens semânticos (bg-card, border) sigam a
// preferência do sistema e apareçam claros sobre um layout escuro.
export const viewport: Viewport = {
  colorScheme: 'dark',
  themeColor: '#020617',
  userScalable: false,
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="pt-BR" className="dark bg-background">
      <body className="antialiased">
        <AuthProvider>
          <WebSocketProvider>
            {children}
          </WebSocketProvider>
        </AuthProvider>
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
