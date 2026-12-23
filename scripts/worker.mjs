import { rolldown } from 'rolldown'
import { rm, cp, access } from 'node:fs/promises'
await access('out/index.html')
await rm('dist', { force: true, recursive: true })
await cp('out', 'dist/client', { recursive: true })
const bundle = await rolldown({ input: 'worker/index.ts', platform: 'browser' })
await bundle.write({ format: 'esm', file: 'dist/server/index.js', minify: true })
await bundle.close()
