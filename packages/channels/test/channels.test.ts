import assert from 'node:assert/strict'
import test from 'node:test'
import { CHANNEL_PROFILES, validateChannelDraft } from '../src/index.ts'

test('小红书：标题超长与外链都阻塞', () => {
  const issues = validateChannelDraft(CHANNEL_PROFILES.xiaohongshu, {
    channel: 'xiaohongshu',
    title: '这是一个明显超过二十个字的标题用来测试校验闸是否生效',
    body: '正文里放了链接 https://example.com',
    cta: '评论区扣 1',
  })
  assert.ok(issues.some(issue => issue.code === 'TITLE_TOO_LONG' && issue.level === 'block'))
  assert.ok(issues.some(issue => issue.code === 'LINK_NOT_ALLOWED' && issue.level === 'block'))
})

test('公众号：长标题与链接允许通过阻塞项', () => {
  const issues = validateChannelDraft(CHANNEL_PROFILES.wechat, {
    channel: 'wechat',
    title: '一篇足够长的公众号标题，用来讨论内容工程与渠道定稿的关系',
    body: '正文可以放 GitHub 链接 https://github.com/example/repo',
    cta: '下一步看仓库',
    tags: ['内容工程', 'AI'],
  })
  assert.equal(issues.some(issue => issue.level === 'block'), false)
})

test('缺少 CTA 只警告不阻塞', () => {
  const issues = validateChannelDraft(CHANNEL_PROFILES.zhihu, {
    channel: 'zhihu',
    title: '如何评价内容工作流',
    body: '先给结论，再展开论证。',
  })
  assert.ok(issues.some(issue => issue.code === 'CTA_MISSING' && issue.level === 'warn'))
  assert.equal(issues.some(issue => issue.level === 'block'), false)
})
