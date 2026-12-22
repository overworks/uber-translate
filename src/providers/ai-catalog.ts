import { aiBaseUrl, normalizeModelId, type AiProvider } from '../lib/ai-settings'

export interface CatalogModel {
  id: string
  name?: string
  supportsText?: boolean
  structuredOutput?: boolean
}

async function requestCatalog(provider: AiProvider, path: string, body?: object) {
  const headers: Record<string, string> = {}
  switch (provider.driver) {
    case 'anthropic':
      headers['x-api-key'] = provider.apiKey
      headers['anthropic-version'] = '2026-10-21'
      break
    case 'gemini':
      headers['x-goog-api-key'] = provider.apiKey
      break
    default:
      if (provider.apiKey) headers.Authorization = `Bearer ${provider.apiKey}`
  }
  if (body) headers['Content-Type'] = 'application/json'
  const response = await fetch(aiBaseUrl(provider) + path, {
    method: body ? 'POST' : 'GET',
    headers,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(12000),
  })
  if (!response.ok) throw new Error(`AI 모델 조회 실패 (HTTP ${response.status})`)
  return await response.json()
}

function completionSupport(capabilities: unknown): boolean | undefined {
  if (!Array.isArray(capabilities) || !capabilities.length) return undefined
  return capabilities.includes('completion')
}

export async function checkOllamaModel(provider: AiProvider, modelId: string): Promise<boolean | undefined> {
  const data = await requestCatalog(provider, '/api/show', { model: modelId })
  return completionSupport(data?.capabilities)
}

export async function listAiModels(provider: AiProvider): Promise<CatalogModel[]> {
  const models = new Map<string, CatalogModel>()
  const cursors = new Set<string>()
  let cursor: string | undefined
  do {
    const query = new URLSearchParams()
    if (cursor) {
      const key = provider.driver === 'gemini' ? 'pageToken' : provider.driver === 'openai' ? 'after' : 'after_id'
      query.set(key, cursor)
    }
    const path = provider.driver === 'ollama' ? '/api/tags' : '/models'
    const data = await requestCatalog(provider, path + (cursor ? `?${query}` : ''))
    const entries = ['ollama', 'gemini'].includes(provider.driver) ? data?.models : data?.data
    if (!Array.isArray(entries)) throw new Error('모델 목록 응답 형식을 확인할 수 없습니다.')
    for (const entry of entries) {
      const rawId = provider.driver === 'ollama' ? entry?.name ?? entry?.model
        : provider.driver === 'gemini' ? entry?.name : entry?.id
      if (typeof rawId !== 'string') continue
      const id = normalizeModelId(provider.driver, rawId)
      if (!id) continue
      const name = provider.driver === 'gemini' ? entry.displayName : entry.display_name
      const structured = entry.capabilities?.structured_outputs?.supported
      models.set(id, {
        id,
        name: typeof name === 'string' ? name : undefined,
        supportsText: provider.driver === 'ollama' ? completionSupport(entry.capabilities)
          : provider.driver === 'gemini' && Array.isArray(entry.supportedGenerationMethods)
            ? entry.supportedGenerationMethods.includes('generateContent') : undefined,
        structuredOutput: provider.driver === 'anthropic' && typeof structured === 'boolean' ? structured : undefined,
      })
    }
    const next = provider.driver === 'gemini' ? data.nextPageToken
      : ['anthropic', 'openai'].includes(provider.driver) && data.has_more ? data.last_id : undefined
    cursor = typeof next === 'string' && next ? next : undefined
    if (cursor) {
      if (cursors.has(cursor)) throw new Error('모델 목록의 페이지 번호가 반복되었습니다.')
      cursors.add(cursor)
    }
  } while (cursor)
  return [...models.values()]
}
