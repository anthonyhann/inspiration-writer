import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import type { LocalRuntimeInfo } from '@iw/shared'
import { profileRouteId, runtimeRouteId } from '@iw/shared'
import { engineLabel, resolveModelRoutes } from '../src/model-routes.ts'
import { SecretStore } from '../src/secrets.ts'
import { Store } from '../src/store.ts'

function runtime(id: LocalRuntimeInfo['id'], overrides: Partial<LocalRuntimeInfo> = {}): LocalRuntimeInfo {
  return {
    id,
    label: id,
    kind: id === 'magpie' ? 'gateway' : 'cli',
    installed: true,
    available: true,
    direct: true,
    detail: '',
    models: [],
    ...overrides,
  }
}

test('用途路由：按节点保存，并分别解析大纲与写稿模型', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'iw-model-routes-'))
  const store = new Store(dataDir)
  const secrets = new SecretStore(dataDir)
  try {
    secrets.save({
      mode: 'api',
      baseUrl: 'mock://current',
      model: 'current-model',
      apiKey: 'sk-test',
    })
    store.updateSettings({
      modelRoutes: {
        outline: 'magpie',
        write: 'codex',
        proofread: 'current',
        summary: 'claude',
      },
    })
    const settings = store.settings()
    assert.deepEqual(settings.modelRoutes, {
      outline: 'magpie',
      write: 'codex',
      proofread: 'current',
      summary: 'claude',
    })

    const resolved = await resolveModelRoutes({
      secrets,
      settings,
      purposes: ['outline', 'write'],
      runtimes: [
        runtime('magpie', {
          baseUrl: 'http://127.0.0.1:3425/v1',
          defaultModel: 'group/cheap-first',
          models: [{ id: 'group/cheap-first', label: 'Cheap First' }],
        }),
        runtime('codex', { command: '/usr/local/bin/codex' }),
      ],
    })
    assert.equal(resolved.outline?.requested, 'magpie')
    assert.equal(resolved.outline?.used, 'magpie')
    assert.ok(resolved.outline?.config?.transport === 'api')
    assert.equal(resolved.outline.config.model, 'group/cheap-first')
    assert.equal(resolved.write?.requested, 'codex')
    assert.equal(resolved.write?.used, 'codex')
    assert.ok(resolved.write?.config?.transport === 'cli')
    assert.equal(resolved.write.config.runtime, 'codex')
    assert.equal(resolved.write.degraded, false)
    assert.equal(engineLabel(resolved.outline!), 'group/cheap-first')
    assert.equal(engineLabel(resolved.write!), 'codex')
  } finally {
    store.close()
    rmSync(dataDir, { recursive: true, force: true })
  }
})

test('节点绑定：不同节点可分别使用任意本机运行时与任意 API 配档', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'iw-multi-route-'))
  const store = new Store(dataDir)
  const secrets = new SecretStore(dataDir)
  try {
    const first = secrets.saveProfile({ name: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat', apiKey: 'sk-deepseek-0001' })
    const second = secrets.saveProfile({ name: '方舟', baseUrl: 'https://ark.cn-beijing.volces.com/api/plan/v3', model: 'doubao-seed', apiKey: 'sk-ark-0002' })

    store.updateSettings({
      modelRoutes: {
        outline: runtimeRouteId('codex'),
        write: profileRouteId(second.id),
        proofread: profileRouteId(first.id),
        summary: runtimeRouteId('claude'),
      },
    })

    const resolved = await resolveModelRoutes({
      secrets,
      settings: store.settings(),
      purposes: ['outline', 'write', 'proofread', 'summary'],
      runtimes: [
        runtime('codex', { command: '/usr/local/bin/codex' }),
        runtime('claude', { command: '/usr/local/bin/claude' }),
      ],
    })

    assert.equal(resolved.outline?.config?.transport, 'cli')
    assert.equal(resolved.outline?.label, 'codex')
    assert.equal(resolved.write?.config?.transport, 'api')
    assert.equal(resolved.write?.config?.model, 'doubao-seed')
    assert.match(resolved.write?.label ?? '', /方舟/)
    assert.equal(resolved.proofread?.config?.model, 'deepseek-chat')
    assert.match(resolved.proofread?.label ?? '', /DeepSeek/)
    assert.equal(resolved.summary?.config?.transport, 'cli')
  } finally {
    store.close()
    rmSync(dataDir, { recursive: true, force: true })
  }
})

test('用途路由：运行时不可用或越界时回退当前连接并标记降级', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'iw-model-routes-fallback-'))
  const store = new Store(dataDir)
  const secrets = new SecretStore(dataDir)
  try {
    secrets.save({
      mode: 'api',
      baseUrl: 'https://api.deepseek.com/v1',
      model: 'deepseek-chat',
      apiKey: 'sk-test',
    })
    store.updateSettings({
      modelRoutes: {
        outline: 'codex',
        write: 'custom',
      },
    })

    const resolved = await resolveModelRoutes({
      secrets,
      settings: store.settings(),
      purposes: ['outline', 'write'],
      runtimes: [
        runtime('codex', { installed: false, available: false, command: undefined }),
      ],
    })
    assert.equal(resolved.outline?.used, 'current')
    assert.equal(resolved.outline?.degraded, true)
    assert.equal(resolved.outline?.config && resolved.outline.config.transport, 'api')
    assert.match(resolved.outline?.notice ?? '', /回退当前连接/)
    assert.equal(resolved.write?.used, 'current')
    assert.equal(resolved.write?.degraded, true)
    assert.match(resolved.write?.notice ?? '', /自定义 CLI/)
  } finally {
    store.close()
    rmSync(dataDir, { recursive: true, force: true })
  }
})
