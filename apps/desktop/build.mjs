import { cp, mkdir, rm } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const root = dirname(fileURLToPath(import.meta.url))
const dist = join(root, 'dist')

await rm(dist, { recursive: true, force: true })
await mkdir(dist, { recursive: true })

const common = {
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node24',
  external: ['electron'],
  sourcemap: true,
  logLevel: 'info',
}

await build({
  ...common,
  entryPoints: [join(root, 'src/main.ts')],
  outfile: join(dist, 'main.cjs'),
})

await build({
  ...common,
  entryPoints: [join(root, 'src/preload.ts')],
  outfile: join(dist, 'preload.cjs'),
})

const webDist = join(root, '../web/dist')
const webTarget = join(root, 'web')
if (existsSync(webDist)) {
  await rm(webTarget, { recursive: true, force: true })
  await cp(webDist, webTarget, { recursive: true })
  console.log('[iw] copied web build to apps/desktop/web')
} else {
  console.log('[iw] web build not found; run pnpm --filter @iw/web build before packaging')
}
