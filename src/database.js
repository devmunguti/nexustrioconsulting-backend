import pg from 'pg'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const { Pool } = pg

export function createPool(connectionString) {
  return new Pool({
    connectionString,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
    ssl: process.env.PGSSLMODE === 'require' ? { rejectUnauthorized: true } : undefined,
  })
}

export async function runMigrations(pool) {
  const migrationPath = fileURLToPath(new URL('../sql/001_testimonials.sql', import.meta.url))
  const migration = await readFile(migrationPath, 'utf8')
  await pool.query(migration)
}
