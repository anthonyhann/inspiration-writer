import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { normalizeFactPass } from './openai.ts'
import {
  channelSystemPrompt,
  channelUserPrompt,
  factSystemPrompt,
  factUserPrompt,
  parseJsonObject,
  panelReviewSystemPrompt,
  panelReviewUserPrompt,
  repairSystemPrompt,
  repairUserPrompt,
  reviewSystemPrompt,
  reviewUserPrompt,
  styleSystemPrompt,
  styleUserPrompt,
} from './prompts.ts'
import type {
  ChannelDraft,
  ChannelInput,
  CliLlmConfig,
  FactInput,
  FactPass,
  HealthResult,
  LlmAdapter,
  PanelReviewInput,
  RepairInput,
  ReviewInput,
  StyleInput,
} from './types.ts'
import type { ContentPatch, ReviewPanelReport } from '@iw/shared'
import { normalizeContentPatches, normalizePanelReview } from './openai.ts'

const DEFAULT_TIMEOUT_MS = 600_000
const MAX_OUTPUT = 2_000_000
const VERSION_TIMEOUT_MS = 8_000

function cliPath(): string {
  const home = homedir()
  const dirs = [
    ...(process.env.PATH ?? '').split(':'),
    '/opt/homebrew/bin',
    '/usr/local/bin',
    '/usr/bin',
    '/bin',
    join(home, '.local/bin'),
    join(home, '.opencode/bin'),
    join(home, '.bun/bin'),
    join(home, '.volta/bin'),
  ]
  const nvmRoot = join(home, '.nvm/versions/node')
  if (existsSync(nvmRoot)) {
    for (const version of readdirSync(nvmRoot)) dirs.push(join(nvmRoot, version, 'bin'))
  }
  return [...new Set(dirs.filter(Boolean))].join(':')
}

function stripAnsi(text: string): string {
  return text.replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '')
}

function appendLimited(current: string, chunk: string): string {
  if (current.length >= MAX_OUTPUT) return current
  return (current + chunk).slice(0, MAX_OUTPUT)
}

function parseJsonLines(text: string): Record<string, unknown>[] {
  const rows: Record<string, unknown>[] = []
  for (const line of text.split('\n')) {
    const value = line.trim()
    if (!value.startsWith('{')) continue
    try {
      const parsed = JSON.parse(value) as unknown
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) rows.push(parsed as Record<string, unknown>)
    } catch {
      // CLI diagnostics and partial frames are ignored.
    }
  }
  return rows
}

function textFromClaude(value: unknown): string {
  if (!value || typeof value !== 'object') return ''
  if (Array.isArray(value)) {
    for (let index = value.length - 1; index >= 0; index -= 1) {
      const text = textFromClaude(value[index])
      if (text.trim()) return text
    }
    return ''
  }
  const row = value as Record<string, unknown>
  if (typeof row.result === 'string') return row.result
  const message = row.message
  if (message && typeof message === 'object') {
    const content = (message as Record<string, unknown>).content
    if (Array.isArray(content)) {
      return content
        .map(item => {
          if (typeof item === 'string') return item
          if (!item || typeof item !== 'object') return ''
          const text = (item as Record<string, unknown>).text
          return typeof text === 'string' ? text : ''
        })
        .filter(Boolean)
        .join('\n')
    }
  }
  return ''
}

export function extractText(runtime: CliLlmConfig['runtime'], stdout: string): string {
  const raw = stripAnsi(stdout).trim()
  if (!raw) return ''
  if (runtime === 'claude') {
    try {
      const parsed = JSON.parse(raw) as unknown
      const text = textFromClaude(parsed)
      if (text.trim()) return text.trim()
    } catch {
      // Fall back to the raw response when a wrapper prints plain text.
    }
  }
  if (runtime === 'codex') {
    const messages: string[] = []
    for (const event of parseJsonLines(raw)) {
      if (event.type !== 'item.completed' && event.type !== 'item.updated') continue
      const item = event.item
      if (!item || typeof item !== 'object') continue
      const row = item as Record<string, unknown>
      const type = typeof row.type === 'string' ? row.type : ''
      if (!type.includes('message')) continue
      if (typeof row.text === 'string' && row.text.trim()) messages.push(row.text.trim())
    }
    if (messages.length) return messages.join('\n')
    if (parseJsonLines(raw).length) return ''
  }
  if (runtime === 'cursor') {
    const messages: string[] = []
    for (const event of parseJsonLines(raw)) {
      const text = typeof event.text === 'string' ? event.text : ''
      if (text.trim()) messages.push(text.trim())
    }
    if (messages.length) return messages.join('\n')
  }
  if (runtime === 'qwen') {
    const frames = raw.split('\n').map(line => line.trim()).filter(line => line.startsWith('{'))
    for (const frame of frames.reverse()) {
      try {
        const parsed = JSON.parse(frame) as { type?: string; is_error?: boolean; result?: unknown; errors?: unknown }
        if (parsed.is_error) {
          const detail = Array.isArray(parsed.errors) ? String(parsed.errors[0] ?? '') : ''
          throw new Error(detail || 'Qwen CLI 执行失败')
        }
        if (typeof parsed.result === 'string' && parsed.result.trim()) return parsed.result.trim()
      } catch (error) {
        if (error instanceof Error && !error.message.includes('JSON')) throw error
        // Keep scanning for a complete result frame.
      }
    }
    return ''
  }
  return raw
}

interface ProcessResult {
  code: number | null
  stdout: string
  stderr: string
}

function runProcess(
  command: string,
  args: string[],
  input: string,
  signal: AbortSignal | undefined,
  cwd: string,
): Promise<ProcessResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      env: { ...process.env, PATH: cliPath() },
      stdio: ['pipe', 'pipe', 'pipe'],
      ...(signal ? { signal } : {}),
    })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', data => { stdout = appendLimited(stdout, String(data)) })
    child.stderr.on('data', data => { stderr = appendLimited(stderr, String(data)) })
    child.stdin.on('error', () => undefined)
    child.on('error', reject)
    child.on('close', code => resolve({ code, stdout, stderr }))
    child.stdin.end(input)
  })
}

export class CliAdapter implements LlmAdapter {
  route = 'local-cli'
  private readonly config: CliLlmConfig

  constructor(config: CliLlmConfig) {
    this.config = config
  }

  private command(prompt: string): { args: string[]; input: string } {
    if (this.config.runtime === 'codex') {
      return {
        args: [
          'exec',
          '--json',
          '--skip-git-repo-check',
          '--sandbox',
          'read-only',
          '--ephemeral',
          ...(this.config.model ? ['-m', this.config.model] : []),
          '-',
        ],
        input: prompt,
      }
    }
    if (this.config.runtime === 'claude') {
      return {
        args: [
          '-p',
          '--output-format',
          'json',
          '--no-session-persistence',
          '--tools',
          '',
          ...(this.config.model ? ['--model', this.config.model] : []),
        ],
        input: prompt,
      }
    }
    if (this.config.runtime === 'qwen') {
      return {
        args: [
          '-p',
          '--output-format',
          'json',
          ...(this.config.model ? ['-m', this.config.model] : []),
        ],
        input: prompt,
      }
    }
    if (this.config.runtime === 'cursor') {
      return {
        args: [
          '--print',
          '--output-format',
          'text',
          ...(this.config.model ? ['--model', this.config.model] : []),
        ],
        input: prompt,
      }
    }
    const args = [...(this.config.args ?? [])]
    const replaced = args.some(arg => arg.includes('{prompt}'))
    return {
      args: args.map(arg => arg.replaceAll('{prompt}', prompt)),
      input: replaced ? '' : prompt,
    }
  }

  private async run(prompt: string, signal?: AbortSignal, onToken?: (text: string) => void): Promise<string> {
    const dir = mkdtempSync(join(tmpdir(), 'iw-cli-'))
    const timeout = AbortSignal.timeout(this.config.timeoutMs ?? DEFAULT_TIMEOUT_MS)
    const combined = signal ? AbortSignal.any([signal, timeout]) : timeout
    const request = this.command(prompt)
    try {
      const result = await runProcess(this.config.command, request.args, request.input, combined, dir)
      if (result.code !== 0) {
        const detail = stripAnsi(result.stderr || result.stdout).trim().slice(0, 600)
        throw new Error(detail || `本机 CLI 退出码 ${result.code ?? 'unknown'}`)
      }
      const text = extractText(this.config.runtime, result.stdout)
      if (!text.trim()) throw new Error('本机 CLI 没有返回文本')
      onToken?.(text)
      return text
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }

  private prompt(system: string, user: string): string {
    return `<system>\n${system}\n</system>\n\n${user}`
  }

  async factPass(input: FactInput, signal?: AbortSignal): Promise<FactPass> {
    const text = await this.run(this.prompt(factSystemPrompt(), factUserPrompt(input)), signal)
    return normalizeFactPass(text, input)
  }

  async stylePass(input: StyleInput, onToken: (text: string) => void, signal?: AbortSignal): Promise<string> {
    return this.run(this.prompt(styleSystemPrompt(), styleUserPrompt(input)), signal, onToken)
  }

  async panelReviewPass(input: PanelReviewInput, signal?: AbortSignal): Promise<ReviewPanelReport> {
    const text = await this.run(this.prompt(panelReviewSystemPrompt(input.format), panelReviewUserPrompt(input)), signal)
    const report = normalizePanelReview(text)
    if (!report.judges.length) throw new Error('审稿面板没有返回有效结果')
    return report
  }

  async repairPass(input: RepairInput, signal?: AbortSignal): Promise<ContentPatch[]> {
    const text = await this.run(this.prompt(repairSystemPrompt(), repairUserPrompt(input)), signal)
    return normalizeContentPatches(text)
  }

  async reviewPass(input: ReviewInput, signal?: AbortSignal): Promise<string> {
    return this.run(this.prompt(reviewSystemPrompt(), reviewUserPrompt(input)), signal)
  }

  async channelDraft(input: ChannelInput, signal?: AbortSignal): Promise<ChannelDraft> {
    const text = await this.run(this.prompt(channelSystemPrompt(), channelUserPrompt(input)), signal)
    const parsed = parseJsonObject(text)
    const title = typeof parsed.title === 'string' ? parsed.title.trim() : input.masterTitle
    const body = typeof parsed.body === 'string' ? parsed.body.trim() : input.masterBody
    const cta = typeof parsed.cta === 'string' ? parsed.cta.trim() : '下一步'
    const tags = Array.isArray(parsed.tags)
      ? parsed.tags.map(tag => (typeof tag === 'string' ? tag.trim().slice(0, 24) : '')).filter(Boolean).slice(0, input.rules.tagsMax)
      : []
    return {
      title: title.slice(0, input.rules.titleMax),
      body: body.slice(0, 20_000),
      cta: cta.slice(0, 120),
      tags,
    }
  }

  async healthcheck(signal?: AbortSignal): Promise<HealthResult> {
    const started = Date.now()
    const dir = mkdtempSync(join(tmpdir(), 'iw-cli-check-'))
    try {
      const result = await runProcess(this.config.command, ['--version'], '', signal ?? AbortSignal.timeout(VERSION_TIMEOUT_MS), dir)
      const detail = stripAnsi(result.stdout || result.stderr).trim().split('\n')[0]?.slice(0, 160) || '命令可执行'
      return {
        ok: result.code === 0 || Boolean(detail),
        latencyMs: Date.now() - started,
        detail: result.code === 0 ? detail : `${detail}（未提供 --version，成稿时再验证）`,
      }
    } catch (error) {
      return {
        ok: false,
        latencyMs: Date.now() - started,
        detail: error instanceof Error ? error.message : '本机 CLI 不可用',
      }
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }
}
