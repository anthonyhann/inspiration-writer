import { resolve } from 'node:path'
import { existsSync } from 'node:fs'
import { startServer } from './index.ts'

const envFile = process.env.IW_ENV_FILE ? resolve(process.env.IW_ENV_FILE) : resolve('.env')
if (existsSync(envFile)) {
  try {
    process.loadEnvFile(envFile)
    console.log(`[iw] loaded env ${envFile}`)
  } catch (error) {
    console.warn(`[iw] could not load env ${envFile}: ${error instanceof Error ? error.message : error}`)
  }
}

const port = Number(process.env.PORT ?? 7380)
const dataDir = resolve(process.env.IW_DATA_DIR ?? 'data')
const staticDir = process.env.IW_STATIC_DIR ? resolve(process.env.IW_STATIC_DIR) : undefined

startServer({ dataDir, port, staticDir }).then(({ port: actualPort }) => {
  console.log(`[iw] local server http://127.0.0.1:${actualPort}`)
  console.log(`[iw] data dir ${dataDir}`)
  console.log('[iw] auth: local email + password')
})
