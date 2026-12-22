export const AI_DRIVERS = {
  openai: { label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', custom: false },
  anthropic: { label: 'Anthropic', baseUrl: 'https://api.anthropic.com/v1', custom: false },
  gemini: { label: 'Gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta', custom: false },
  ollama: { label: 'Ollama', baseUrl: 'http://localhost:11434', custom: true },
  compatible: { label: 'OpenAI 호환', baseUrl: 'https://api.openai.com/v1', custom: true },
} as const

export type AiDriverId = keyof typeof AI_DRIVERS

export interface AiModel {
  id: string
  remoteId: string
  name?: string
  prompt: string
}

export interface AiProvider {
  id: string
  name: string
  driver: AiDriverId
  baseUrl: string
  apiKey: string
  models: AiModel[]
}

export interface AiTarget {
  type: 'ai'
  providerId: string
  modelId: string
}

export function isAiDriver(value: unknown): value is AiDriverId {
  return typeof value === 'string' && Object.hasOwn(AI_DRIVERS, value)
}

export function parseBaseUrl(value: string): string {
  const url = new URL(value)
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new Error('HTTP(S) Base URL을 입력하세요. 인증 정보는 API 키 필드에 입력하세요.')
  }
  return url.href.replace(/\/+$/, '')
}

export function aiBaseUrl(provider: AiProvider): string {
  const info = AI_DRIVERS[provider.driver]
  if (!info.custom) return info.baseUrl
  try {
    return parseBaseUrl(provider.baseUrl)
  } catch {
    throw new Error('AI 프로바이더의 HTTP(S) Base URL을 확인하세요.')
  }
}

export function findAiModel(providers: AiProvider[], target: AiTarget) {
  const provider = providers.find((item) => item.id === target.providerId)
  const model = provider?.models.find((item) => item.id === target.modelId)
  return provider && model ? { provider, model } : undefined
}

export function normalizeModelId(driver: AiDriverId, id: string): string {
  return driver === 'gemini' ? id.trim().replace(/^models\//, '') : id.trim()
}
