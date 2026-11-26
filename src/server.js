import 'dotenv/config'
import { createApp } from './app.js'
import { createPool } from './database.js'
import { loadConfig } from './config.js'

const config = loadConfig()
const pool = createPool(config.databaseUrl)
const app = createApp({ pool, config })

const server = app.listen(config.port, () => {
  console.log(`Nexus Trio website API listening on port ${config.port}`)
})

async function shutdown(signal) {
  console.log(`${signal} received; closing the testimonial API.`)
  server.close(async (serverError) => {
    if (serverError) {
      console.error('Failed to close the HTTP server:', serverError)
      process.exitCode = 1
    }
    try {
      await pool.end()
    } catch (poolError) {
      console.error('Failed to close the database pool:', poolError)
      process.exitCode = 1
    }
  })
}

process.once('SIGINT', () => shutdown('SIGINT'))
process.once('SIGTERM', () => shutdown('SIGTERM'))
