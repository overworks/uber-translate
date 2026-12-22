import { aiBaseUrl, findAiModel, isAiDriver, type AiProvider, type AiTarget } from './ai-settings'

export const PROVIDER_LABELS = {
  builtin: 'Chrome 내장 번역기',
  google: 'Google 번역',
  deepl: 'DeepL',
  libretranslate: 'LibreTranslate',
} as const

export type ProviderId = keyof typeof PROVIDER_LABELS
export type TranslationTarget = { type: 'service'; id: ProviderId } | AiTarget

/** Google Cloud Translation v2 — API 키 하나로 동작 */
export interface GoogleConfig {
  apiKey: string
}

export interface DeeplConfig {
  apiKey: string
}

/** LibreTranslate — self-host/공개 인스턴스마다 URL·키가 다르므로 사용자 입력 */
export interface LibreTranslateConfig {
  /** 인스턴스 URL (예: http://localhost:5000, https://libretranslate.com) */
  baseUrl: string
  /** 인스턴스가 요구할 때만 필요 (공개 인스턴스 등) */
  apiKey: string
}

interface LegacyLlmConfig {
  baseUrl: string
  apiKey: string
  model: string
  /** (선택) system 프롬프트. 비어있으면 기본 프롬프트 사용. {{target}}/{{source}} 치환 지원 */
  prompt: string
}

export interface SelectionSettings {
  trigger: 'manual' | 'always' | 'alt'
  minLength: number
}

export interface WritingSettings {
  trigger: 'manual' | 'focus'
  textInputs: boolean
  searchInputs: boolean
  textareas: boolean
  contentEditable: boolean
  showWhenEmpty: boolean
  hiddenSites: string[]
}

export interface Settings {
  selection: SelectionSettings
  writing: WritingSettings
  activeTarget: TranslationTarget
  aiProviders: AiProvider[]
  /** 대상 언어 (BCP-47) */
  targetLang: string
  /** 입력창 작성 번역의 대상 언어 */
  writingTargetLang: string
  /** 출발 언어. 'auto' = 자동 감지 */
  sourceLang: string
  google: GoogleConfig
  deepl: DeeplConfig
  libretranslate: LibreTranslateConfig
}

export const DEFAULT_SETTINGS: Settings = {
  selection: { trigger: 'manual', minLength: 2 },
  writing: {
    trigger: 'manual', textInputs: true, searchInputs: false,
    textareas: true, contentEditable: true, showWhenEmpty: false, hiddenSites: [],
  },
  activeTarget: { type: 'service', id: 'builtin' },
  aiProviders: [],
  targetLang: 'ko',
  writingTargetLang: 'en',
  sourceLang: 'auto',
  google: { apiKey: '' },
  deepl: { apiKey: '' },
  libretranslate: { baseUrl: '', apiKey: '' },
}

const KEY = 'settings'
const LEGACY_LLM: LegacyLlmConfig = {
  baseUrl: 'https://api.openai.com/v1', apiKey: '', model: 'gpt-4o-mini', prompt: '',
}
type StoredSettings = Partial<Settings> & { activeProvider?: string; llm?: Partial<LegacyLlmConfig> }

/** 저장된 설정을 기본값과 깊게 병합해 반환한다. */
export async function getSettings(): Promise<Settings> {
  return normalizeSettings((await chrome.storage.local.get(KEY))[KEY])
}

export function normalizeSettings(stored?: StoredSettings): Settings {
  if (!stored) return structuredClone(DEFAULT_SETTINGS)
  const { activeProvider, llm, ...current } = stored
  const aiProviders = Array.isArray(current.aiProviders)
    ? current.aiProviders.filter((provider) => provider && isAiDriver(provider.driver) && Array.isArray(provider.models))
    : []
  let activeTarget = current.activeTarget
  if (!activeTarget && isProviderId(activeProvider)) activeTarget = { type: 'service', id: activeProvider }
  if (!Array.isArray(current.aiProviders) && (llm || activeProvider === 'llm')) {
    const legacy = { ...LEGACY_LLM, ...llm }
    const configured = (Object.keys(LEGACY_LLM) as (keyof LegacyLlmConfig)[])
      .some((key) => legacy[key] !== LEGACY_LLM[key])
    if (configured || activeProvider === 'llm') {
      aiProviders.push({
        id: 'legacy-openai-compatible',
        name: '이전 LLM 설정',
        driver: 'compatible',
        baseUrl: legacy.baseUrl,
        apiKey: legacy.apiKey,
        models: [{ id: 'legacy-model', remoteId: legacy.model, prompt: legacy.prompt }],
      })
      if (!activeTarget && activeProvider === 'llm') {
        activeTarget = { type: 'ai', providerId: 'legacy-openai-compatible', modelId: 'legacy-model' }
      }
    }
  }
  const merged: Settings = {
    ...DEFAULT_SETTINGS,
    ...current,
    aiProviders,
    activeTarget: validTarget(activeTarget, aiProviders) ? activeTarget : { ...DEFAULT_SETTINGS.activeTarget },
    selection: { ...DEFAULT_SETTINGS.selection, ...stored.selection },
    writing: { ...DEFAULT_SETTINGS.writing, ...stored.writing },
    // google은 스프레드가 아닌 명시적 픽 — v3 시절의 accessToken(만료된 OAuth 토큰)
    // 등 폐기된 키가 저장소에 남아 다시 기록되지 않도록 한다.
    google: { apiKey: stored.google?.apiKey ?? DEFAULT_SETTINGS.google.apiKey },
    deepl: { ...DEFAULT_SETTINGS.deepl, ...stored.deepl },
    libretranslate: { ...DEFAULT_SETTINGS.libretranslate, ...stored.libretranslate },
  }
  if (!['manual', 'always', 'alt'].includes(merged.selection.trigger)) merged.selection.trigger = 'manual'
  const length = merged.selection.minLength
  merged.selection.minLength = typeof length === 'number' && Number.isFinite(length)
    ? Math.max(1, Math.min(1000, Math.round(length))) : DEFAULT_SETTINGS.selection.minLength
  if (!['manual', 'focus'].includes(merged.writing.trigger)) merged.writing.trigger = 'manual'
  for (const key of ['textInputs', 'searchInputs', 'textareas', 'contentEditable', 'showWhenEmpty'] as const) {
    if (typeof merged.writing[key] !== 'boolean') merged.writing[key] = DEFAULT_SETTINGS.writing[key]
  }
  merged.writing.hiddenSites = Array.isArray(merged.writing.hiddenSites)
    ? merged.writing.hiddenSites.filter((site): site is string => typeof site === 'string') : []
  return merged
}

export function isProviderId(id: unknown): id is ProviderId {
  return typeof id === 'string' && Object.hasOwn(PROVIDER_LABELS, id)
}

function validTarget(target: TranslationTarget | undefined, providers: AiProvider[]): target is TranslationTarget {
  if (target?.type === 'service') return isProviderId(target.id)
  if (target?.type !== 'ai') return false
  const selected = findAiModel(providers, target)
  if (!selected?.model.remoteId?.trim()) return false
  try {
    aiBaseUrl(selected.provider)
    return true
  } catch {
    return false
  }
}

export function targetLabel(settings: Settings): string {
  const target = settings.activeTarget
  if (target.type === 'service') return PROVIDER_LABELS[target.id]
  const selected = findAiModel(settings.aiProviders, target)
  return selected ? `${selected.provider.name} · ${selected.model.name ?? selected.model.remoteId}` : 'AI 모델'
}

export function attributionProvider(settings: Settings): ProviderId | undefined {
  return settings.activeTarget.type === 'service' ? settings.activeTarget.id : undefined
}

export async function updateSettings(change: (settings: Settings) => void): Promise<Settings> {
  return navigator.locks.request('uber-translate:settings', async () => {
    const settings = await getSettings()
    change(settings)
    const next = normalizeSettings(settings)
    await chrome.storage.local.set({ [KEY]: next })
    return next
  })
}

export function onSettingsChanged(cb: (settings: Settings) => void): void {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[KEY]) cb(normalizeSettings(changes[KEY].newValue))
  })
}
