import type { Metadata, Viewport } from 'next'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/fraunces'
import '@fontsource-variable/caveat'
import './table.css'

export const metadata: Metadata = {
  title: 'Pieceful · Amalfi Coast',
  description: 'A quiet jigsaw table for a few minutes by the sea.',
}
export const viewport: Viewport = { themeColor: '#eec58c', viewportFit: 'cover' }

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
