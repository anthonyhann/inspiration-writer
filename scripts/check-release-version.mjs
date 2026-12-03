import { readFileSync } from 'node:fs'

const tag = process.argv[2]
if (!tag) {
  console.error('usage: node scripts/check-release-version.mjs v0.1.1')
  process.exit(1)
}

const expected = tag.replace(/^v/, '')
const root = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
const desktop = JSON.parse(readFileSync(new URL('../apps/desktop/package.json', import.meta.url), 'utf8'))

if (root.version !== expected || desktop.version !== expected) {
  console.error(`release version mismatch: tag=${tag}, root=${root.version}, desktop=${desktop.version}`)
  process.exit(1)
}

console.log(`release version ok: ${expected}`)
