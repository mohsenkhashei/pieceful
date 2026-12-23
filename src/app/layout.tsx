import type { Metadata, Viewport } from 'next'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/fraunces'
import '@fontsource-variable/caveat'
import './table.css'
import './gallery.css'

export const metadata: Metadata = {
  title: 'Pieceful · Jigsaw puzzles',
  description: 'Choose a picture and piece it together at a quiet table by the window.',
}
export const viewport: Viewport = { themeColor: '#eec58c', viewportFit: 'cover' }

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
