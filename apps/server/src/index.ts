import { once } from 'node:events'
import { serve } from '@hono/node-server'
import { createApp } from './app.ts'
import { ChannelService } from './channels.ts'
import { EmailService } from './email.ts'
import { ImageService } from './images.ts'
import { ProductionManager } from './production.ts'
import { SecretStore } from './secrets.ts'
import { Store } from './store.ts'

export interface StartOptions {
  dataDir: string
  port?: number
  staticDir?: string
}

export async function startServer({ dataDir, port = 7380, staticDir }: StartOptions) {
  if (process.env.IW_ENV_FILE) {
    try {
      process.loadEnvFile(process.env.IW_ENV_FILE)
    } catch {
      // Optional env file; missing or unreadable is non-fatal.
    }
  }
  const store = new Store(dataDir)
  const secrets = new SecretStore(dataDir)
  const production = new ProductionManager(store, secrets)
  const channels = new ChannelService(store, secrets)
  const email = new EmailService(store)
  const images = new ImageService(store, secrets)
  const app = createApp({ store, secrets, production, channels, images, email, staticDir })
  const server = serve({ fetch: app.fetch, hostname: '127.0.0.1', port })
  await once(server, 'listening')
  const address = server.address()
  const actualPort = typeof address === 'object' && address ? address.port : port
  return {
    port: actualPort,
    store,
    close: () => {
      server.close()
      store.close()
    },
  }
}
