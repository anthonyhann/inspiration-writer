import type { ChannelDraftInput } from '@iw/shared'
import type { ChannelProfile } from './profiles.ts'

export type IssueLevel = 'ok' | 'warn' | 'block'

export interface ValidationIssue {
  level: IssueLevel
  code: string
  message: string
}

const LINK_RE = /https?:\/\/|www\./i
const AI_LABEL_RE = /AI\s*(生成|辅助生成)|人工智能生成/i

export function validateChannelDraft(profile: ChannelProfile, draft: ChannelDraftInput): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const title = draft.title.trim()
  const body = draft.body.trim()
  const tags = draft.tags ?? []

  if (!title) issues.push({ level: 'block', code: 'TITLE_EMPTY', message: '标题不能为空' })
  if (title.length > profile.titleMax) {
    issues.push({
      level: 'block',
      code: 'TITLE_TOO_LONG',
      message: `标题 ${title.length} 字，${profile.label}上限 ${profile.titleMax} 字`,
    })
  }
  if (!body) issues.push({ level: 'block', code: 'BODY_EMPTY', message: '正文不能为空' })
  if (!profile.allowLinks && LINK_RE.test(body)) {
    issues.push({ level: 'block', code: 'LINK_NOT_ALLOWED', message: `${profile.label}不允许外链` })
  }
  if (tags.length > profile.tagsMax) {
    issues.push({
      level: 'warn',
      code: 'TOO_MANY_TAGS',
      message: `标签 ${tags.length} 个，建议不超过 ${profile.tagsMax} 个`,
    })
  }
  if (AI_LABEL_RE.test(body) || AI_LABEL_RE.test(title)) {
    issues.push({
      level: 'warn',
      code: 'AI_LABEL_IN_COPY',
      message: '正文出现「AI 生成」字样；发布时请在平台完成 AIGC 声明，正文可按需删去',
    })
  }
  if (!draft.cta?.trim()) {
    issues.push({ level: 'warn', code: 'CTA_MISSING', message: '缺少 CTA，建议补一句下一步' })
  }
  return issues
}

export function hasBlockingIssue(issues: ValidationIssue[]): boolean {
  return issues.some(issue => issue.level === 'block')
}
