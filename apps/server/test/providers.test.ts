import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { SecretStore } from '../src/secrets.ts'

test('模型配置：BYOK、Magpie、本机 CLI 与 Multica 边界', () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'iw-providers-'))
  const secrets = new SecretStore(dataDir)
  try {
    const api = secrets.save({
      mode: 'api',
      baseUrl: 'https://api.deepseek.com/v1',
      model: 'deepseek-chat',
      apiKey: 'sk-test',
    })
    assert.equal(api.mode, 'api')
    assert.equal(api.transport, 'api')
    assert.equal(api.configured, true)

    const magpie = secrets.save({
      mode: 'local',
      runtime: 'magpie',
      baseUrl: 'http://127.0.0.1:3425/v1',
      model: 'group/cheap-first',
    })
    assert.equal(magpie.provider, 'magpie')
    assert.equal(magpie.transport, 'api')
    assert.equal(magpie.configured, true)
    const magpieConfig = secrets.llmConfig()
    assert.ok(magpieConfig && magpieConfig.transport === 'api')
    assert.equal(magpieConfig.baseUrl, 'http://127.0.0.1:3425/v1')

    const codex = secrets.save({
      mode: 'local',
      runtime: 'codex',
      baseUrl: '',
      model: '',
      command: '/usr/local/bin/codex',
    })
    assert.equal(codex.provider, 'cli')
    assert.equal(codex.transport, 'cli')
    assert.equal(codex.configured, true)
    const cliConfig = secrets.llmConfig()
    assert.ok(cliConfig && cliConfig.transport === 'cli')
    assert.equal(cliConfig.runtime, 'codex')

    assert.throws(() => secrets.save({
      mode: 'local',
      runtime: 'multica',
      baseUrl: '',
      model: '',
      command: '/usr/local/bin/multica',
    }), /Multica/)
  } finally {
    rmSync(dataDir, { recursive: true, force: true })
  }
})
