import { getSettings, saveSettings, type ProviderId, type Settings } from '../lib/settings'
import { LANGUAGES, SOURCE_LANGUAGES } from '../lib/languages'
import { translate } from '../lib/translate-client'
import { getProvider, PROVIDER_LABELS } from '../providers'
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

/** provider 선택에 따라 관련 설정 섹션만 표시 */
function updateVisibility() {
  const p = provider.value as ProviderId
  $('google-config').classList.toggle('hidden', p !== 'google')
  $('google-legal').classList.toggle('hidden', p !== 'google')
  $('deepl-legal').classList.toggle('hidden', p !== 'deepl')
  $('deepl-config').classList.toggle('hidden', p !== 'deepl')
  $('libretranslate-config').classList.toggle('hidden', p !== 'libretranslate')
  $('llm-config').classList.toggle('hidden', p !== 'llm')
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
  provider.value = s.activeProvider
  sourceLang.value = s.sourceLang
  targetLang.value = s.targetLang
  $<HTMLSelectElement>('writingTargetLang').value = s.writingTargetLang
  $<HTMLTextAreaElement>('hiddenSelectionSites').value = (await getHiddenSelectionSites()).join('\n')
  ;($('google-apiKey') as HTMLInputElement).value = s.google.apiKey
  ;($('deepl-apiKey') as HTMLInputElement).value = s.deepl.apiKey
  ;($('libretranslate-baseUrl') as HTMLInputElement).value = s.libretranslate.baseUrl
  ;($('libretranslate-apiKey') as HTMLInputElement).value = s.libretranslate.apiKey
  ;($('llm-baseUrl') as HTMLInputElement).value = s.llm.baseUrl
  ;($('llm-apiKey') as HTMLInputElement).value = s.llm.apiKey
  ;($('llm-model') as HTMLInputElement).value = s.llm.model
  ;($('llm-prompt') as HTMLTextAreaElement).value = s.llm.prompt
  updateVisibility()
  for (const id of ['save', 'test', 'test-translate']) $<HTMLButtonElement>(id).disabled = false
}
void load().catch(() => {
  $('status').className = 'err'
  $('status').textContent = '설정을 불러오지 못했습니다. 페이지를 새로고침해 주세요.'
})

/** 사용자 입력 URL 호스트에 대한 런타임 host 권한 요청 (optional_host_permissions) */
async function ensureHostPermission(baseUrl: string): Promise<void> {
  try {
    const origin = new URL(baseUrl).origin + '/*'
    const has = await chrome.permissions.contains({ origins: [origin] })
    if (!has) await chrome.permissions.request({ origins: [origin] })
  } catch {
    /* URL 파싱 실패 등은 무시 — fetch 시점에 오류로 드러남 */
  }
}

/** 현재 폼 값을 Settings로 수집 */
async function collectSettings(): Promise<Settings> {
  const minLength = $<HTMLInputElement>('selection-minLength')
  if (!minLength.checkValidity() || !Number.isInteger(minLength.valueAsNumber) || minLength.valueAsNumber < 1 || minLength.valueAsNumber > 1000) {
    minLength.reportValidity()
    throw new Error('최소 선택 글자 수는 1~1,000 사이의 정수로 입력하세요.')
  }
  const s = await getSettings()
  return {
    ...s,
    selection: { trigger: selectionTrigger.value as Settings['selection']['trigger'], minLength: minLength.valueAsNumber },
    writing: {
      ...s.writing,
      trigger: writingTrigger.value as Settings['writing']['trigger'],
      ...Object.fromEntries(writingFlags.map((key) => [key, $<HTMLInputElement>(`writing-${key}`).checked])),
      hiddenSites: readSites('hiddenWritingSites'),
    },
    activeProvider: provider.value as ProviderId,
    sourceLang: sourceLang.value,
    targetLang: targetLang.value,
    writingTargetLang: $<HTMLSelectElement>('writingTargetLang').value,
    google: { apiKey: ($('google-apiKey') as HTMLInputElement).value.trim() },
    deepl: { apiKey: ($('deepl-apiKey') as HTMLInputElement).value.trim() },
    libretranslate: {
      baseUrl: ($('libretranslate-baseUrl') as HTMLInputElement).value.trim(),
      apiKey: ($('libretranslate-apiKey') as HTMLInputElement).value.trim(),
    },
    llm: {
      baseUrl: ($('llm-baseUrl') as HTMLInputElement).value.trim(),
      apiKey: ($('llm-apiKey') as HTMLInputElement).value.trim(),
      model: ($('llm-model') as HTMLInputElement).value.trim(),
      prompt: ($('llm-prompt') as HTMLTextAreaElement).value.trim(),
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

/** 저장 + (LLM/LibreTranslate) 런타임 host 권한 확보 */
async function persist(next: Settings): Promise<void> {
  const hiddenSites = readSites('hiddenSelectionSites')
  if (next.activeProvider === 'llm' && next.llm.baseUrl) {
    await ensureHostPermission(next.llm.baseUrl)
  }
  if (next.activeProvider === 'libretranslate' && next.libretranslate.baseUrl) {
    await ensureHostPermission(next.libretranslate.baseUrl)
  }
  await saveSettings(next)
  await saveHiddenSelectionSites(hiddenSites)
}

$<HTMLButtonElement>('save').addEventListener('click', async () => {
  const status = $('status')
  status.className = ''
  $<HTMLButtonElement>('save').disabled = true
  try {
    await persist(await collectSettings())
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
    const next = await collectSettings()
    await persist(next) // background/직접 fetch가 동일 설정·권한을 쓰도록 먼저 저장
    const label = PROVIDER_LABELS[next.activeProvider]
    const provider = getProvider(next.activeProvider)

    // 옵션 페이지는 host 권한이 있으면 CORS 없이 직접 fetch 가능.
    const detail =
      mode === 'connection' && provider.test
        ? await provider.test(next)
        : await sampleTranslate(next)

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
