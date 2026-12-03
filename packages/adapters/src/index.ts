import { CliAdapter } from './cli.ts'
import { MockAdapter } from './mock.ts'
import { OpenAiCompatibleAdapter } from './openai.ts'
import type { LlmAdapter, LlmConfig } from './types.ts'

export * from './types.ts'
export * from './mock.ts'
export * from './openai.ts'
export * from './prompts.ts'
export * from './cli.ts'

export function createAdapter(config: LlmConfig, fetchImpl: typeof fetch = fetch): LlmAdapter {
  if (config.transport === 'cli') return new CliAdapter(config)
  if (config.baseUrl.startsWith('mock://')) return new MockAdapter()
  return new OpenAiCompatibleAdapter(config, fetchImpl)
}
