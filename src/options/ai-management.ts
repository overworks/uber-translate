import modelMetadataPath from 'virtual:ai-model-metadata-path'
import {
  AI_DRIVERS, aiBaseUrl, isAiDriver, normalizeModelId, parseBaseUrl, type AiProvider,
} from '../lib/ai-settings'
import type { ModelMetadataSnapshot } from '../lib/model-metadata'
import { getSettings, updateSettings, type Settings } from '../lib/settings'
import { checkOllamaModel, listAiModels, type CatalogModel } from '../providers/ai-catalog'
import { ensureHostPermission } from './host-permission'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T

export function initAiManagement(initial: Settings, onChange: (settings: Settings) => void) {
  const management = $<HTMLFieldSetElement>('ai-management')
  const picker = $<HTMLSelectElement>('ai-provider')
  const driver = $<HTMLSelectElement>('ai-driver')
  const name = $<HTMLInputElement>('ai-name')
  const url = $<HTMLInputElement>('ai-url')
  const key = $<HTMLInputElement>('ai-key')
  const modelPicker = $<HTMLSelectElement>('ai-model')
  const remoteId = $<HTMLInputElement>('ai-model-id')
  const prompt = $<HTMLTextAreaElement>('ai-prompt')
  const catalogPicker = $<HTMLSelectElement>('ai-catalog')
  const status = $('ai-status')
  let providers = initial.aiProviders
  const catalog = new Map<string, CatalogModel>()
  let catalogProviderId: string | undefined
  let snapshotRequest: Promise<ModelMetadataSnapshot> | undefined
  let modelInfoRevision = 0

  for (const [id, info] of Object.entries(AI_DRIVERS)) driver.add(new Option(info.label, id))

  const current = () => providers.find((item) => item.id === picker.value)

  function updateUrl() {
    if (!isAiDriver(driver.value)) return
    const info = AI_DRIVERS[driver.value]
    $('ai-url-field').classList.toggle('hidden', !info.custom)
    url.required = info.custom
    key.required = !info.custom
  }

  function loadModelMetadata() {
    snapshotRequest ??= fetch(chrome.runtime.getURL(modelMetadataPath))
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        return response.json() as Promise<ModelMetadataSnapshot>
      })
      .catch((error) => {
        snapshotRequest = undefined
        throw new Error('모델 메타데이터를 불러오지 못했습니다.', { cause: error })
      })
    return snapshotRequest
  }

  function metadata(snapshot: ModelMetadataSnapshot | undefined, provider: AiProvider, id: string) {
    if (!snapshot || provider.driver === 'ollama') return undefined
    const catalogId = provider.driver === 'gemini' ? 'google' : provider.driver === 'compatible'
      ? snapshot.baseUrls[aiBaseUrl(provider)] : provider.driver
    const models = catalogId && Object.hasOwn(snapshot.models, catalogId) ? snapshot.models[catalogId] : undefined
    return models && Object.hasOwn(models, id) ? models[id] : undefined
  }

  async function showModelInfo() {
    const revision = ++modelInfoRevision
    const info = $('ai-model-info')
    const id = remoteId.value.trim()
    const provider = current()
    let supportsStructured = catalog.get(id)?.structuredOutput
    if (supportsStructured === undefined && provider && provider.driver !== 'ollama' && id) {
      info.textContent = ''
      try {
        const snapshot = await loadModelMetadata()
        supportsStructured = metadata(snapshot, provider, normalizeModelId(provider.driver, id))?.structuredOutput
      } catch { /* Metadata is optional when displaying model capabilities. */ }
    }
    if (revision !== modelInfoRevision) return
    info.textContent = supportsStructured === undefined ? ''
      : supportsStructured ? '카탈로그의 구조화 출력 표시 · 지원' : '카탈로그의 구조화 출력 표시 · 미지원'
  }

  function renderModel() {
    const model = current()?.models.find((item) => item.id === modelPicker.value)
    remoteId.value = model?.remoteId ?? ''
    prompt.value = model?.prompt ?? ''
    catalogPicker.value = model?.remoteId ?? ''
    $('ai-save-model').textContent = model ? '모델 저장' : '모델 추가'
    $<HTMLButtonElement>('ai-remove-model').disabled = !model
    void showModelInfo()
  }

  function renderProvider(modelId = '') {
    const provider = current()
    driver.value = provider?.driver ?? 'openai'
    driver.disabled = Boolean(provider)
    name.value = provider?.name ?? ''
    url.value = provider?.baseUrl ?? AI_DRIVERS.openai.baseUrl
    key.value = provider?.apiKey ?? ''
    updateUrl()
    $('ai-models').classList.toggle('hidden', !provider)
    $<HTMLButtonElement>('ai-remove-provider').disabled = !provider
    if (catalogProviderId !== provider?.id) {
      catalog.clear()
      catalogProviderId = undefined
      catalogPicker.replaceChildren()
    }
    $('ai-catalog-field').classList.toggle('hidden', catalog.size === 0)
    modelPicker.replaceChildren(new Option('새 모델', ''))
    for (const model of provider?.models ?? []) {
      modelPicker.add(new Option(model.name ?? (model.remoteId || '모델 ID 입력 필요'), model.id))
    }
    modelPicker.value = modelId
    if (!modelPicker.value) modelPicker.selectedIndex = 0
    renderModel()
  }

  function renderPicker(providerId = '', modelId = '') {
    picker.replaceChildren(new Option('새 프로바이더', ''))
    for (const item of providers) picker.add(new Option(item.name, item.id))
    picker.value = providerId
    if (!picker.value) picker.selectedIndex = 0
    renderProvider(modelId)
  }

  function apply(next: Settings, providerId: string, modelId?: string) {
    providers = next.aiProviders
    renderPicker(providerId, modelId)
    onChange(next)
  }

  async function run(action: () => Promise<string>) {
    management.disabled = true
    status.textContent = '처리 중…'
    try {
      status.textContent = await action()
    } catch (error) {
      status.textContent = error instanceof Error ? error.message : String(error)
    } finally {
      management.disabled = false
    }
  }

  driver.addEventListener('change', () => {
    if (!isAiDriver(driver.value)) return
    url.value = AI_DRIVERS[driver.value].baseUrl
    updateUrl()
  })
  picker.addEventListener('change', () => { status.textContent = ''; renderProvider() })
  modelPicker.addEventListener('change', renderModel)
  remoteId.addEventListener('input', () => void showModelInfo())
  catalogPicker.addEventListener('change', () => {
    if (catalogPicker.value) remoteId.value = catalogPicker.value
    void showModelInfo()
  })

  $('ai-provider-form').addEventListener('submit', (event) => {
    event.preventDefault()
    void run(async () => {
      const existing = current()
      const id = existing?.id ?? crypto.randomUUID()
      const selectedDriver = existing?.driver ?? driver.value
      if (!isAiDriver(selectedDriver)) throw new Error('드라이버를 선택하세요.')
      const info = AI_DRIVERS[selectedDriver]
      const next = await updateSettings((settings) => {
        const saved = settings.aiProviders.find((item) => item.id === id)
        if (existing && !saved) throw new Error('프로바이더가 삭제되었습니다. 설정을 다시 여세요.')
        const item = {
          id, driver: selectedDriver, name: name.value.trim() || info.label,
          baseUrl: info.custom ? parseBaseUrl(url.value.trim()) : info.baseUrl,
          apiKey: key.value.trim(), models: saved?.models ?? [],
        }
        if (!info.custom && !item.apiKey) throw new Error('API 키를 입력하세요.')
        if (saved) Object.assign(saved, item)
        else settings.aiProviders.push(item)
      })
      catalogProviderId = undefined
      apply(next, id)
      return '프로바이더를 저장했습니다. 모델을 추가할 수 있습니다.'
    })
  })

  $('ai-list').addEventListener('click', () => void run(async () => {
    const provider = current()
    if (!provider) throw new Error('프로바이더를 선택하세요.')
    await ensureHostPermission(aiBaseUrl(provider))
    const latest = (await getSettings()).aiProviders.find((item) => item.id === provider.id)
    if (!latest || aiBaseUrl(latest) !== aiBaseUrl(provider) || latest.apiKey !== provider.apiKey) {
      throw new Error('프로바이더 설정이 바뀌었습니다. 설정을 다시 여세요.')
    }
    catalog.clear()
    catalogPicker.replaceChildren(new Option('모델 선택', ''))
    $('ai-catalog-field').classList.add('hidden')
    const [models, snapshot] = await Promise.all([
      listAiModels(latest),
      latest.driver === 'ollama' ? undefined : loadModelMetadata(),
    ])
    catalogProviderId = latest.id
    for (const model of models) {
      const info = metadata(snapshot, latest, model.id)
      if (model.supportsText === false || info?.supportsText === false) continue
      catalog.set(model.id, {
        ...model, name: model.name ?? info?.name,
        structuredOutput: model.structuredOutput ?? info?.structuredOutput,
      })
      const label = model.name ?? info?.name
      catalogPicker.add(new Option(label && label !== model.id ? `${label} (${model.id})` : model.id, model.id))
    }
    $('ai-catalog-field').classList.toggle('hidden', catalog.size === 0)
    return catalog.size ? `번역 후보 모델 ${catalog.size}개를 불러왔습니다.` : '모델 ID를 직접 입력할 수 있습니다.'
  }))

  $('ai-model-form').addEventListener('submit', (event) => {
    event.preventDefault()
    void run(async () => {
      const provider = current()
      if (!provider) throw new Error('프로바이더를 선택하세요.')
      const modelId = modelPicker.value || crypto.randomUUID()
      const editing = Boolean(modelPicker.value)
      const remote = normalizeModelId(provider.driver, remoteId.value)
      if (!remote) throw new Error('모델 ID를 입력하세요.')
      const listed = catalog.get(remote)
      if (provider.driver === 'ollama' && listed?.supportsText === undefined) {
        const origin = new URL(aiBaseUrl(provider)).origin + '/*'
        if (await chrome.permissions.contains({ origins: [origin] })) {
          const supportsText = await checkOllamaModel(provider, remote).catch(() => undefined)
          if (supportsText === false) throw new Error('이 Ollama 모델은 텍스트 생성을 지원하지 않습니다.')
        }
      }
      const next = await updateSettings((settings) => {
        const saved = settings.aiProviders.find((item) => item.id === provider.id)
        if (!saved) throw new Error('프로바이더가 삭제되었습니다.')
        if (saved.baseUrl !== provider.baseUrl || saved.apiKey !== provider.apiKey) {
          throw new Error('프로바이더 설정이 바뀌었습니다. 설정을 다시 여세요.')
        }
        if (saved.models.some((model) => model.id !== modelId && model.remoteId === remote)) {
          throw new Error('이미 등록한 모델입니다.')
        }
        const model = saved.models.find((item) => item.id === modelId)
        if (editing && !model) throw new Error('모델이 삭제되었습니다.')
        const item = {
          id: modelId, remoteId: remote, prompt: prompt.value.trim(),
          name: listed?.name ?? (model?.remoteId === remote ? model.name : undefined),
        }
        if (model) Object.assign(model, item)
        else saved.models.push(item)
      })
      apply(next, provider.id, modelId)
      return '모델을 저장했습니다. 활성 번역 대상에서 선택할 수 있습니다.'
    })
  })

  async function remove(modelId?: string) {
    const provider = current()
    if (!provider) throw new Error('프로바이더를 선택하세요.')
    const next = await updateSettings((settings) => {
      if (modelId) {
        const saved = settings.aiProviders.find((item) => item.id === provider.id)
        if (saved) saved.models = saved.models.filter((item) => item.id !== modelId)
      } else {
        settings.aiProviders = settings.aiProviders.filter((item) => item.id !== provider.id)
      }
    })
    apply(next, modelId ? provider.id : '')
    return modelId ? '모델을 삭제했습니다.' : '프로바이더와 등록 모델을 삭제했습니다.'
  }

  $('ai-remove-provider').addEventListener('click', () => void run(() => remove()))
  $('ai-remove-model').addEventListener('click', () => {
    const modelId = modelPicker.value
    if (modelId) void run(() => remove(modelId))
  })
  renderPicker()
  management.disabled = false
}
