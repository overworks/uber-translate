import { aiBaseUrl, findAiModel } from '../lib/ai-settings'
import { getSettings, PROVIDER_LABELS, targetLabel, updateSettings, type Settings, type TranslationTarget } from '../lib/settings'
import { listAiModels } from '../providers/ai-catalog'
import { initAiManagement } from './ai-management'
import { ensureHostPermission } from './host-permission'
import { LANGUAGES, SOURCE_LANGUAGES } from '../lib/languages'
import { translate } from '../lib/translate-client'
import { getProvider } from '../providers'
import { googleBadge, deeplBadge, GOOGLE_DISCLAIMER } from '../lib/attribution'
import { getHiddenSelectionSites, saveHiddenSelectionSites } from '../lib/site-settings'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T

const provider = $<HTMLSelectElement>('provider')
const sourceLang = $<HTMLSelectElement>('sourceLang')
const targetLang = $<HTMLSelectElement>('targetLang')
const selectionTrigger = $<HTMLSelectElement>('selection-trigger')
const writingTrigger = $<HTMLSelectElement>('writing-trigger')
const writingFlags = ['textInputs', 'searchInputs', 'textareas', 'contentEditable', 'showWhenEmpty'] as const

function updateBehaviorControls() {
  $<HTMLInputElement>('selection-minLength').disabled = selectionTrigger.value === 'manual'
  for (const key of writingFlags) $<HTMLInputElement>(`writing-${key}`).disabled = writingTrigger.value === 'manual'
}
selectionTrigger.addEventListener('change', updateBehaviorControls)
writingTrigger.addEventListener('change', updateBehaviorControls)
$('quiet-mode').addEventListener('click', () => {
  selectionTrigger.value = 'manual'
  writingTrigger.value = 'manual'
  updateBehaviorControls()
  $('status').textContent = '모두 수동으로 변경했습니다. 설정 저장을 눌러 적용하세요.'
})


// 어트리뷰션: 공식 배지 + (Google) 보증 부인 문구(원문) 주입
$('google-badge').appendChild(googleBadge('color'))
$('google-disclaimer').textContent = GOOGLE_DISCLAIMER
$('deepl-badge').appendChild(deeplBadge('color'))

function fillLangSelect(sel: HTMLSelectElement, list: { code: string; label: string }[]) {
  for (const l of list) {
    const opt = document.createElement('option')
    opt.value = l.code
    opt.textContent = `${l.label} (${l.code})`
    sel.appendChild(opt)
  }
}
fillLangSelect(sourceLang, SOURCE_LANGUAGES)
fillLangSelect(targetLang, LANGUAGES)
fillLangSelect($<HTMLSelectElement>('writingTargetLang'), LANGUAGES)

let settings: Settings
const targets = new Map<string, TranslationTarget>()

function targetValue(target: TranslationTarget): string {
  return target.type === 'service' ? target.id : JSON.stringify([target.providerId, target.modelId])
}

function renderTargets(next: Settings, selected = targetValue(next.activeTarget)) {
  settings = next
  provider.querySelector('optgroup')?.remove()
  targets.clear()
  for (const id of Object.keys(PROVIDER_LABELS) as (keyof typeof PROVIDER_LABELS)[]) {
    targets.set(id, { type: 'service', id })
  }
  const group = document.createElement('optgroup')
  group.label = '등록한 AI 모델'
  for (const ai of next.aiProviders) {
    try { aiBaseUrl(ai) } catch { continue }
    for (const model of ai.models) {
      if (!model.remoteId.trim()) continue
      const target = { type: 'ai', providerId: ai.id, modelId: model.id } as const
      const value = targetValue(target)
      targets.set(value, target)
      group.append(new Option(`${ai.name} · ${model.name ?? model.remoteId}`, value))
    }
  }
  if (group.childElementCount) provider.append(group)
  provider.value = targets.has(selected) ? selected : targetValue(next.activeTarget)
  updateVisibility()
}

/** provider 선택에 따라 관련 설정 섹션만 표시 */
function updateVisibility() {
  const target = targets.get(provider.value)
  const p = target?.type === 'service' ? target.id : undefined
  $('google-config').classList.toggle('hidden', p !== 'google')
  $('google-legal').classList.toggle('hidden', p !== 'google')
  $('deepl-legal').classList.toggle('hidden', p !== 'deepl')
  $('deepl-config').classList.toggle('hidden', p !== 'deepl')
  $('libretranslate-config').classList.toggle('hidden', p !== 'libretranslate')
}
provider.addEventListener('change', updateVisibility)

async function load() {
  const s = await getSettings()
  selectionTrigger.value = s.selection.trigger
  $<HTMLInputElement>('selection-minLength').value = String(s.selection.minLength)
  writingTrigger.value = s.writing.trigger
  for (const key of writingFlags) $<HTMLInputElement>(`writing-${key}`).checked = s.writing[key]
  $<HTMLTextAreaElement>('hiddenWritingSites').value = s.writing.hiddenSites.join('\n')
  updateBehaviorControls()
  renderTargets(s)
  sourceLang.value = s.sourceLang
  targetLang.value = s.targetLang
  $<HTMLSelectElement>('writingTargetLang').value = s.writingTargetLang
  $<HTMLTextAreaElement>('hiddenSelectionSites').value = (await getHiddenSelectionSites()).join('\n')
  ;($('google-apiKey') as HTMLInputElement).value = s.google.apiKey
  ;($('deepl-apiKey') as HTMLInputElement).value = s.deepl.apiKey
  ;($('libretranslate-baseUrl') as HTMLInputElement).value = s.libretranslate.baseUrl
  ;($('libretranslate-apiKey') as HTMLInputElement).value = s.libretranslate.apiKey
  initAiManagement(s, (next) => {
    const selected = provider.value
    const previous = settings.activeTarget
    renderTargets(next, selected)
    if (previous.type === 'ai' && !findAiModel(next.aiProviders, previous)) {
      $('status').className = ''
      $('status').textContent = '활성 모델이 삭제되어 Chrome 내장 번역기로 전환했습니다.'
    }
  })
  for (const id of ['save', 'test', 'test-translate']) $<HTMLButtonElement>(id).disabled = false
}
void load().catch(() => {
  $('status').className = 'err'
  $('status').textContent = '설정을 불러오지 못했습니다. 페이지를 새로고침해 주세요.'
})

/** 현재 폼에서 변경할 설정을 읽는다. */
function collectSettings(): Omit<Settings, 'aiProviders'> {
  const minLength = $<HTMLInputElement>('selection-minLength')
  if (!minLength.checkValidity() || !Number.isInteger(minLength.valueAsNumber) || minLength.valueAsNumber < 1 || minLength.valueAsNumber > 1000) {
    minLength.reportValidity()
    throw new Error('최소 선택 글자 수는 1~1,000 사이의 정수로 입력하세요.')
  }
  const activeTarget = targets.get(provider.value)
  if (!activeTarget) throw new Error('활성 번역 대상을 선택하세요.')
  return {
    selection: { trigger: selectionTrigger.value as Settings['selection']['trigger'], minLength: minLength.valueAsNumber },
    writing: {
      ...settings.writing,
      trigger: writingTrigger.value as Settings['writing']['trigger'],
      ...Object.fromEntries(writingFlags.map((key) => [key, $<HTMLInputElement>(`writing-${key}`).checked])),
      hiddenSites: readSites('hiddenWritingSites'),
    },
    activeTarget,
    sourceLang: sourceLang.value,
    targetLang: targetLang.value,
    writingTargetLang: $<HTMLSelectElement>('writingTargetLang').value,
    google: { apiKey: ($('google-apiKey') as HTMLInputElement).value.trim() },
    deepl: { apiKey: ($('deepl-apiKey') as HTMLInputElement).value.trim() },
    libretranslate: {
      baseUrl: ($('libretranslate-baseUrl') as HTMLInputElement).value.trim(),
      apiKey: ($('libretranslate-apiKey') as HTMLInputElement).value.trim(),
    },
  }
}

function readSites(id: string): string[] {
  const sites = $<HTMLTextAreaElement>(id).value.toLowerCase().split(/\s+/).filter(Boolean)
  if (sites.some((site) => {
    try { return new URL(`https://${site}`).host !== site || /[/?#@*]/.test(site) }
    catch { return true }
  })) throw new Error('사이트 예외에는 URL 대신 호스트 이름만 입력하세요 (예: example.com).')
  return [...new Set(sites)]
}

async function persist(form: Omit<Settings, 'aiProviders'>): Promise<Settings> {
  const hiddenSites = readSites('hiddenSelectionSites')
  const target = form.activeTarget
  const selected = target.type === 'ai' ? findAiModel(settings.aiProviders, target) : undefined
  const baseUrl = selected ? aiBaseUrl(selected.provider) : undefined
  if (baseUrl) await ensureHostPermission(baseUrl)
  if (target.type === 'service' && target.id === 'libretranslate' && form.libretranslate.baseUrl) {
    await ensureHostPermission(form.libretranslate.baseUrl)
  }
  const next = await updateSettings((latest) => {
    if (target.type === 'ai') {
      const actual = findAiModel(latest.aiProviders, target)
      if (!actual || !actual.model.remoteId || aiBaseUrl(actual.provider) !== baseUrl) {
        throw new Error('AI 모델 설정이 바뀌었습니다. 설정을 다시 여세요.')
      }
    }
    Object.assign(latest, form)
  })
  settings = next
  await saveHiddenSelectionSites(hiddenSites)
  return next
}

$<HTMLButtonElement>('save').addEventListener('click', async () => {
  const status = $('status')
  status.className = ''
  $<HTMLButtonElement>('save').disabled = true
  try {
    await persist(collectSettings())
    status.textContent = '저장되었습니다. 열린 페이지에도 적용됩니다 ✓'
  } catch (e) {
    status.className = 'err'
    status.textContent = e instanceof Error ? e.message : String(e)
  } finally {
    $<HTMLButtonElement>('save').disabled = false
  }
})

// 대상 언어가 영어면 한국어 샘플, 아니면 영어 샘플 (같은 언어쌍 회피)로 실제 번역
async function sampleTranslate(next: Settings): Promise<string> {
  const toEnglish = next.targetLang.toLowerCase().startsWith('en')
  const req = toEnglish
    ? { text: ['안녕하세요'], source: 'ko', target: next.targetLang }
    : { text: ['Hello'], source: 'en', target: next.targetLang }
  const res = await translate(req, next)
  const translated = res.translations[0] ?? ''
  if (!translated) throw new Error('빈 응답을 받았습니다.')
  return `"${translated}"`
}

/**
 * 테스트 실행 — 현재 설정을 저장한 뒤 검증한다.
 * - connection: provider의 경량 test()(예: LLM은 GET /models)로 실제 번역 없이 설정만 확인.
 *   test()가 없는 provider는 자동으로 샘플 번역으로 폴백.
 * - translate: 언제나 샘플 문장을 실제로 번역해 결과를 보여줌.
 */
async function runTest(mode: 'connection' | 'translate') {
  const out = $('test-status')
  out.className = ''
  out.textContent = '테스트 중…'
  try {
    const next = await persist(collectSettings())
    const label = targetLabel(next)
    const target = next.activeTarget
    let detail: string
    if (mode === 'connection' && target.type === 'ai') {
      const selected = findAiModel(next.aiProviders, target)
      if (!selected) throw new Error('등록한 AI 모델을 찾을 수 없습니다.')
      detail = `모델 ${(await listAiModels(selected.provider)).length}개 확인`
    } else {
      const provider = target.type === 'service' ? getProvider(target.id) : undefined
      detail = mode === 'connection' && provider?.test ? await provider.test(next) : await sampleTranslate(next)
    }

    out.className = 'ok'
    out.textContent = `${mode === 'translate' ? '번역 성공' : '연결 성공'} ✓ (${label}: ${detail})`
  } catch (e) {
    out.className = 'err'
    out.textContent = `${mode === 'translate' ? '번역 실패' : '연결 실패'}: ${
      e instanceof Error ? e.message : String(e)
    }`
  }
}

$<HTMLButtonElement>('test').addEventListener('click', () => void runTest('connection'))
$<HTMLButtonElement>('test-translate').addEventListener('click', () => void runTest('translate'))
