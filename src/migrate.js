import 'dotenv/config'
import { loadConfig } from './config.js'
import { createPool, runMigrations } from './database.js'

const config = loadConfig()
const pool = createPool(config.databaseUrl)

try {
  await runMigrations(pool)
  console.log('Database migrations completed.')
} finally {
  await pool.end()
}
