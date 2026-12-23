import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import type { Database, Statement } from '../worker/db'

// Exercise the same queries and transactional batches as D1, without external services.
export function database(): Database {
  const sql = new DatabaseSync(':memory:')
  sql.exec(readFileSync('drizzle/0001_players.sql', 'utf8'))
  sql.exec(readFileSync('drizzle/0002_visits.sql', 'utf8'))
  sql.exec(readFileSync('drizzle/0003_sessions.sql', 'utf8'))
  sql.exec(readFileSync('drizzle/0004_rooms.sql', 'utf8'))
  function prepare(query: string, ...params: (string | number | null)[]): Statement {
    const stmt = sql.prepare(query)
    return {
      bind: (...args) => prepare(query, ...args),
      async first<T>() {
        return (stmt.get(...params) ?? null) as T | null
      },
      async all<T>() {
        return { results: stmt.all(...params) as T[] }
      },
      async run() {
        return { meta: { changes: Number(stmt.run(...params).changes) } }
      },
    }
  }
  return {
    prepare,
    async batch(entries) {
      sql.exec('BEGIN')
      try {
        const results = await Promise.all(entries.map((s) => s.run()))
        sql.exec('COMMIT')
        return results
      } catch (error) {
        sql.exec('ROLLBACK')
        throw error
      }
    },
  }
}
