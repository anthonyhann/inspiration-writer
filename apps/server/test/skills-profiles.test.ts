import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { composeSkillInstructions, skillsForFormat, BUILTIN_WRITING_SKILLS } from '@iw/shared'
import { SecretStore } from '../src/secrets.ts'
import { Store } from '../src/store.ts'
import { startServer } from '../src/index.ts'

test('写作 Skill：按体裁过滤，指令进入策划与成稿两阶段', () => {
  const articleSkills = skillsForFormat('article')
  const scriptSkills = skillsForFormat('script')

  assert.ok(articleSkills.some(skill => skill.id === 'one-idea-one-paragraph'), '文章应包含段落结构 Skill')
  assert.ok(!scriptSkills.some(skill => skill.id === 'one-idea-one-paragraph'), '脚本不应包含纯文章 Skill')
  assert.ok(scriptSkills.some(skill => skill.id === 'script-shot-discipline'), '脚本应包含口播画面分离 Skill')
  assert.ok(articleSkills.some(skill => skill.id === 'reader-insight-boundary'), '应包含读者动机边界 Skill')

  const plan = composeSkillInstructions(articleSkills, 'plan')
  const write = composeSkillInstructions(articleSkills, 'write')
  assert.match(plan, /写作 Skill/)
  assert.match(plan, /替代解释|读者动机/)
  assert.match(write, /写作 Skill/)
  assert.match(write, /去 AI 腔|禁用以下模式/)
  assert.ok(write.length > plan.length, '成稿阶段应包含更多写作指令')

  assert.equal(composeSkillInstructions([], 'write'), '')
  const selected = skillsForFormat('article', ['no-ai-cadence'])
  assert.equal(selected.length, 1)
  assert.equal(selected[0].id, 'no-ai-cadence')
})

test('内置 Skill 每条都有可执行指令且 id 唯一', () => {
  const ids = BUILTIN_WRITING_SKILLS.map(skill => skill.id)
  assert.equal(new Set(ids).size, ids.length)
  for (const skill of BUILTIN_WRITING_SKILLS) {
    assert.ok(skill.instructions.length > 20, `${skill.id} 缺少写作指令`)
    assert.ok(skill.appliesTo.length > 0, `${skill.id} 没有适用体裁`)
  }
})

test('多套 BYOK 配档：保存、切换、删除与旧数据迁移', () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'iw-profiles-'))
  const secrets = new SecretStore(dataDir)
  try {
    secrets.saveProfile({ name: 'DeepSeek 主力', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat', apiKey: 'sk-deepseek-secret-key-0001' })
    secrets.saveProfile({ name: '方舟备用', baseUrl: 'https://ark.cn-beijing.volces.com/api/plan', model: 'doubao-seed', apiKey: 'sk-ark-secret-key-0002' })

    let profiles = secrets.profiles()
    assert.equal(profiles.length, 2)
    assert.ok(profiles.some(profile => profile.name === '方舟备用' && profile.isDefault), '最后保存的应为使用中')
    assert.ok(profiles.every(profile => !JSON.stringify(profile).includes('secret-key')), '公开数据不得泄露明文 Key')

    const deepseek = profiles.find(profile => profile.name === 'DeepSeek 主力')!
    secrets.activateProfile(deepseek.id)
    profiles = secrets.profiles()
    assert.ok(profiles.find(profile => profile.id === deepseek.id)!.isDefault)
    const config = secrets.llmConfig()
    assert.equal(config?.transport === 'api' ? config.model : '', 'deepseek-chat')

    secrets.deleteProfile(deepseek.id)
    profiles = secrets.profiles()
    assert.equal(profiles.length, 1)
    assert.equal(profiles[0].name, '方舟备用')
  } finally {
    rmSync(dataDir, { recursive: true, force: true })
  }
})

test('配档接口：保存后可切换，并保留多套配置', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'iw-profiles-api-'))
  const server = await startServer({ dataDir, port: 0 })
  const base = `http://127.0.0.1:${server.port}`
  try {
    const register = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'profiles@example.com', password: 'profiles-password' }),
    })
    const cookie = register.headers.get('set-cookie')?.split(';')[0]

    const first = await fetch(`${base}/api/profiles`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: cookie! },
      body: JSON.stringify({ name: '主力', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat', apiKey: 'sk-first' }),
    })
    assert.equal(first.status, 200)
    const second = await fetch(`${base}/api/profiles`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: cookie! },
      body: JSON.stringify({ name: '备用', baseUrl: 'https://ark.cn-beijing.volces.com/api/plan', model: 'doubao', apiKey: 'sk-second' }),
    })
    assert.equal(second.status, 200)

    const listed = await fetch(`${base}/api/profiles`, { headers: { cookie: cookie! } }).then(response => response.json())
    assert.equal(listed.profiles.length, 2)

    const firstId = listed.profiles.find((profile: { name: string }) => profile.name === '主力').id
    const activated = await fetch(`${base}/api/profiles/${firstId}/activate`, {
      method: 'POST',
      headers: { cookie: cookie! },
    })
    assert.equal(activated.status, 200)
    const provider = await activated.json() as { provider: { model: string; profileId: string } }
    assert.equal(provider.provider.model, 'deepseek-chat')
    assert.equal(provider.provider.profileId, firstId)

    const removed = await fetch(`${base}/api/profiles/${firstId}`, { method: 'DELETE', headers: { cookie: cookie! } })
    const removedBody = await removed.json() as { profiles: { name: string }[] }
    assert.equal(removedBody.profiles.length, 1)
    assert.equal(removedBody.profiles[0].name, '备用')
  } finally {
    server.close()
    rmSync(dataDir, { recursive: true, force: true })
  }
})

test('旧版单套 secrets.json 可被读取并迁移为配档', () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'iw-profiles-legacy-'))
  const store = new Store(dataDir)
  try {
    writeFileSync(join(dataDir, 'secrets.json'), JSON.stringify({
      mode: 'api',
      transport: 'api',
      baseUrl: 'https://api.deepseek.com/v1',
      model: 'deepseek-chat',
      apiKey: 'sk-legacy',
    }), { mode: 0o600 })
    const secrets = new SecretStore(dataDir)
    const provider = secrets.provider()
    assert.equal(provider.configured, true)
    assert.equal(provider.model, 'deepseek-chat')
    const profiles = secrets.profiles()
    assert.equal(profiles.length, 1)
    assert.equal(profiles[0].name, '默认连接')
  } finally {
    store.close()
    rmSync(dataDir, { recursive: true, force: true })
  }
})

test('配档去重：带 id 保存只更新不新增，删除后不再复活', () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'iw-profile-dedupe-'))
  const secrets = new SecretStore(dataDir)
  try {
    const created = secrets.saveProfile({ name: '主力', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat', apiKey: 'sk-dedupe-0001' })
    assert.equal(secrets.profiles().length, 1)

    // 带同一个 id 再保存：应更新而非新增
    const updated = secrets.saveProfile({ id: created.id, name: '主力改名', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-reasoner', apiKey: 'sk-dedupe-0002' })
    assert.equal(updated.id, created.id)
    let profiles = secrets.profiles()
    assert.equal(profiles.length, 1)
    assert.equal(profiles[0].name, '主力改名')
    assert.equal(profiles[0].model, 'deepseek-reasoner')

    secrets.saveProfile({ name: '备用', baseUrl: 'https://ark.cn-beijing.volces.com/api/plan/v3', model: 'doubao', apiKey: 'sk-dedupe-0003' })
    profiles = secrets.profiles()
    assert.equal(profiles.length, 2)

    const removed = secrets.deleteProfile(created.id)
    assert.equal(removed.ok, true)
    assert.equal(removed.profiles.length, 1)
    assert.equal(removed.profiles[0].name, '备用')
    // 再读一次，确认没有被旧结构重新合成
    assert.equal(secrets.profiles().length, 1)
    assert.equal(secrets.profiles()[0].name, '备用')
  } finally {
    rmSync(dataDir, { recursive: true, force: true })
  }
})
