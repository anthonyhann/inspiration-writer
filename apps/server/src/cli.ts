import { resolve } from 'node:path'
import { startServer } from './index.ts'

const port = Number(process.env.PORT ?? 7380)
const dataDir = resolve(process.env.IW_DATA_DIR ?? 'data')
const staticDir = process.env.IW_STATIC_DIR ? resolve(process.env.IW_STATIC_DIR) : undefined

startServer({ dataDir, port, staticDir }).then(({ port: actualPort }) => {
  console.log(`[iw] local server http://127.0.0.1:${actualPort}`)
  console.log(`[iw] data dir ${dataDir}`)
  console.log('[iw] auth: local email + password')
})
