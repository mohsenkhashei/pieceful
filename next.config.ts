import type { NextConfig } from 'next'

const config: NextConfig = {
  devIndicators: false,
  output: process.env.NEXT_PUBLIC_LEDGER === '1' ? 'export' : undefined,
}
export default config
