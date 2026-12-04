import { createHash, randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, relative, resolve } from 'node:path'
import { createAdapter, MockAdapter, type ChannelDraft as AdaptedDraft } from '@iw/adapters'
import { CHANNEL_PROFILES, hasBlockingIssue, validateChannelDraft } from '@iw/channels'
import type { ChannelDraftRecord, ExportResult } from '@iw/shared'
import type { Item } from '@iw/core'
import { SecretStore } from './secrets.ts'
import { Store } from './store.ts'
import { engineLabel, isMockConfig, resolveModelRoutes } from './model-routes.ts'

function draftId(itemId: string, channel: string): string {
  return `chd_${itemId}_${channel}`
}

function slugify(title: string): string {
  const slug = title
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
  return slug || 'untitled'
}

function hashFile(content: string): string {
  return createHash('sha256').update(content).digest('hex')
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length)
  let cursor = 0
  async function worker() {
    while (cursor < items.length) {
      const index = cursor++
      results[index] = await fn(items[index])
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return results
}

export class ChannelService {
  private readonly store: Store
  private readonly secrets: SecretStore

  constructor(store: Store, secrets: SecretStore) {
    this.store = store
    this.secrets = secrets
  }

  async generate(itemId: string): Promise<ChannelDraftRecord[]> {
    const state = this.store.loadState()
    const item = state.items.find(row => row.id === itemId)
    if (!item) throw new Error('找不到这条内容')
    const production = this.store.latestProduction(itemId)
    const masterBody = production?.article || item.body
    const masterTitle = production?.plan?.title || item.title
    const route = (await resolveModelRoutes({
      secrets: this.secrets,
      settings: this.store.settings(),
      purposes: ['write'],
    })).write!
    const config = route.config
    const adapter = config ? createAdapter(config) : new MockAdapter()
    const baseEngine = engineLabel(route)
    const routeDegraded = route.degraded || !config || isMockConfig(config)

    const drafts = await mapLimit(Object.values(CHANNEL_PROFILES), 3, async profile => {
      try {
        const draft = await adapter.channelDraft(
          {
            masterTitle,
            masterBody,
            channel: profile.label,
            ...(production?.plan?.blueprint ? { blueprint: production.plan.blueprint } : {}),
            rules: {
              titleMax: profile.titleMax,
              allowLinks: profile.allowLinks,
              tagsMax: profile.tagsMax,
              tone: profile.tone,
              language: profile.language,
              hooks: profile.hooks,
              ctaRules: profile.ctaRules,
              formatRules: profile.formatRules,
            },
          },
          AbortSignal.timeout(60_000),
        )
        const issues = validateChannelDraft(profile, {
          channel: profile.id,
          title: draft.title,
          body: draft.body,
          cta: draft.cta,
          tags: draft.tags,
        })
        return this.record(item, profile, draft, issues, baseEngine, routeDegraded)
      } catch {
        const mock = new MockAdapter()
        const draft = await mock.channelDraft({
          masterTitle,
          masterBody,
          channel: profile.label,
          ...(production?.plan?.blueprint ? { blueprint: production.plan.blueprint } : {}),
          rules: {
            titleMax: profile.titleMax,
            allowLinks: profile.allowLinks,
            tagsMax: profile.tagsMax,
            tone: profile.tone,
            language: profile.language,
            hooks: profile.hooks,
            ctaRules: profile.ctaRules,
            formatRules: profile.formatRules,
          },
        })
        const issues = validateChannelDraft(profile, {
          channel: profile.id,
          title: draft.title,
          body: draft.body,
          cta: draft.cta,
          tags: draft.tags,
        })
        return this.record(item, profile, draft, issues, 'local-structure', true)
      }
    })

    this.store.deleteChannelDrafts(itemId)
    for (const draft of drafts) this.store.saveChannelDraft(draft)
    return this.store.channelDrafts(itemId)
  }

  private record(
    item: Item,
    profile: (typeof CHANNEL_PROFILES)[keyof typeof CHANNEL_PROFILES],
    draft: AdaptedDraft,
    issues: ChannelDraftRecord['checkResult'],
    engine: string,
    degraded: boolean,
  ): ChannelDraftRecord {
    const now = new Date().toISOString()
    return {
      id: draftId(item.id, profile.id),
      itemId: item.id,
      channel: profile.id,
      label: profile.label,
      title: draft.title,
      body: draft.body,
      cta: draft.cta,
      tags: draft.tags,
      status: hasBlockingIssue(issues) ? 'blocked' : 'checked',
      checkResult: issues,
      engine,
      degraded,
      updatedAt: now,
    }
  }

  list(itemId: string): ChannelDraftRecord[] {
    return this.store.channelDrafts(itemId)
  }

  update(id: string, patch: { title?: string; body?: string; cta?: string; tags?: string[] }): ChannelDraftRecord {
    const draft = this.store.getChannelDraft(id)
    if (!draft) throw new Error('找不到渠道版')
    const next = {
      ...draft,
      title: patch.title?.trim().slice(0, 200) ?? draft.title,
      body: patch.body?.trim().slice(0, 20_000) ?? draft.body,
      cta: patch.cta?.trim().slice(0, 120) ?? draft.cta,
      tags: patch.tags?.map(tag => tag.trim().slice(0, 24)).filter(Boolean).slice(0, 12) ?? draft.tags,
      updatedAt: new Date().toISOString(),
    }
    return this.check(next)
  }

  check(draft: ChannelDraftRecord): ChannelDraftRecord {
    const profile = CHANNEL_PROFILES[draft.channel as keyof typeof CHANNEL_PROFILES]
    if (!profile) throw new Error('找不到渠道特性卡')
    const issues = validateChannelDraft(profile, {
      channel: profile.id,
      title: draft.title,
      body: draft.body,
      cta: draft.cta,
      tags: draft.tags,
    })
    const next: ChannelDraftRecord = {
      ...draft,
      status: hasBlockingIssue(issues) ? 'blocked' : 'checked',
      checkResult: issues,
      updatedAt: new Date().toISOString(),
    }
    this.store.saveChannelDraft(next)
    return next
  }

  exportPackage(itemId: string): ExportResult {
    const item = this.store.loadState().items.find(row => row.id === itemId)
    if (!item) throw new Error('找不到这条内容')
    const drafts = this.store.channelDrafts(itemId)
    if (!drafts.length) throw new Error('还没有渠道版，请先做渠道定稿')
    const blocked = drafts.filter(draft => draft.status === 'blocked')
    if (blocked.length) {
      throw Object.assign(new Error(`有 ${blocked.length} 个渠道版未通过校验，先修掉再出包`), { code: 'VALIDATION_BLOCKED' })
    }

    const settings = this.store.settings()
    const root = resolve(settings.exportDir?.trim() || join(homedir(), 'Documents', '灵感写手'))
    mkdirSync(root, { recursive: true })
    const stamp = new Date().toISOString().slice(0, 10)
    let target = join(root, `${stamp}-${slugify(item.title)}`)
    let suffix = 2
    while (existsSync(target)) target = join(root, `${stamp}-${slugify(item.title)}-v${suffix++}`)
    mkdirSync(join(target, 'channels'), { recursive: true })
    mkdirSync(join(target, 'images'), { recursive: true })

    const production = this.store.latestProduction(itemId)
    const masterTitle = production?.plan?.title || item.title
    const master = [
      `# ${masterTitle}`,
      '',
      `> ${item.body.split('\n')[0] || '本机母稿'}`,
      '',
      production?.article || item.body,
      '',
    ].join('\n')
    const files: string[] = []
    const write = (name: string, content: string) => {
      const path = join(target, name)
      mkdirSync(join(path, '..'), { recursive: true })
      writeFileSync(path, content, 'utf8')
      files.push(relative(target, path))
      return path
    }

    write('master.md', master)
    for (const draft of drafts) {
      const path = `channels/${draft.channel}.md`
      const lines = [
        '---',
        `channel: ${draft.label}`,
        `status: ${draft.status}`,
        `engine: ${draft.engine}`,
        `degraded: ${draft.degraded}`,
        `aiLabel: true`,
        `updatedAt: ${draft.updatedAt}`,
        '---',
        '',
        `# ${draft.title}`,
        '',
        draft.body,
        '',
        `CTA：${draft.cta}`,
        draft.tags.length ? `标签：${draft.tags.map(tag => `#${tag}`).join(' ')}` : '',
        '',
      ]
      write(path, lines.join('\n'))
    }

    const manifest = {
      itemId,
      title: item.title,
      createdAt: new Date().toISOString(),
      engine: production?.engine ?? 'local-structure',
      degraded: production?.degraded ?? true,
      channels: drafts.map(draft => ({ channel: draft.channel, label: draft.label, status: draft.status, issues: draft.checkResult })),
      contents: [] as { path: string; sha256: string }[],
    }
    manifest.contents = files.map(file => ({ path: file, sha256: hashFile(readFileSync(join(target, file), 'utf8')) }))
    write('manifest.json', JSON.stringify(manifest, null, 2))

    const sums = files
      .map(file => `${hashFile(readFileSync(join(target, file), 'utf8'))}  ${file}`)
      .join('\n')
    write('SHA256SUMS.txt', `${sums}\n`)

    const checklist = [
      `# 发布清单 · ${item.title}`,
      '',
      `导出时间：${new Date().toLocaleString('zh-CN')}`,
      `母稿：master.md`,
      '',
      ...drafts.map(draft => [
        `## ${draft.label}`,
        `- 文件：channels/${draft.channel}.md`,
        `- 标题：${draft.title}`,
        `- CTA：${draft.cta}`,
        `- 校验：${draft.status === 'checked' ? '通过' : '需处理'}`,
        ...draft.checkResult.map(issue => `  - [${issue.level}] ${issue.message}`),
        '',
      ].join('\n')),
      '## 手发步骤',
      '1. 打开对应平台编辑器。',
      '2. 复制渠道版标题、正文、CTA 与标签。',
      '3. 按平台要求完成 AIGC 声明与封面图。',
      '4. 发布后回到发布中心回填链接与时间。',
    ].join('\n')
    write('publish-checklist.md', checklist)

    return { path: target, files, channels: drafts.map(draft => draft.label) }
  }
}
