// Cloudflare Workers Builds runs this only on the production branch.
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

if (process.env.WORKERS_CI_BRANCH !== 'develop') throw Error('Only develop can deploy')
const id = process.env.D1_DATABASE_ID
if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id ?? ''))
  throw Error('Set the D1_DATABASE_ID build variable')
const config = 'dist/wrangler.json'
writeFileSync(
  config,
  JSON.stringify({
    name: 'pieceful',
    main: 'server/index.js',
    compatibility_date: '2026-04-01',
    workers_dev: true,
    preview_urls: false,
    keep_vars: true,
    durable_objects: { bindings: [{ name: 'ROOMS', class_name: 'PuzzleRoom' }] },
    migrations: [{ tag: 'v1', new_sqlite_classes: ['PuzzleRoom'] }],
    assets: { directory: 'client', binding: 'ASSETS', run_worker_first: true },
    d1_databases: [
      { binding: 'DB', database_name: 'pieceful', database_id: id, migrations_dir: '../drizzle' },
    ],
  }),
)
function wrangler(...args) {
  execFileSync('npx', ['--yes', 'wrangler@4.177.0', ...args, '--config', config], {
    stdio: 'inherit',
  })
}
wrangler('d1', 'migrations', 'apply', 'DB', '--remote')
wrangler('deploy')
