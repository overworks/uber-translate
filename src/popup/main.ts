import { translate } from '../lib/translate-client'
import { attributionProvider, getSettings, updateSettings, targetLabel, PROVIDER_LABELS } from '../lib/settings'
import { LANGUAGES } from '../lib/languages'
import type { PageMessage } from '../lib/messaging'
import { addHistory, historyProvider, getHistory, clearHistory, type HistoryEntry } from '../lib/history'
import { attributionBadge } from '../lib/attribution'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T

const targetSel = $<HTMLSelectElement>('target')
const input = $<HTMLTextAreaElement>('input')
const result = $<HTMLDivElement>('result')
const resultWrap = $<HTMLDivElement>('resultWrap')
const copyBtn = $<HTMLButtonElement>('copy')
const copyLabel = copyBtn.querySelector('.copy-label') as HTMLSpanElement
const providerEl = $<HTMLSpanElement>('provider')
const attribution = $<HTMLDivElement>('attribution')

for (const lang of LANGUAGES) {
  const opt = document.createElement('option')
  opt.value = lang.code
  opt.textContent = lang.label
  targetSel.appendChild(opt)
}

async function init() {
  const settings = await getSettings()
  targetSel.value = settings.targetLang
  providerEl.textContent = targetLabel(settings)
  // Google/DeepL 사용 시 결과 인접 어트리뷰션 배지 표시 (provider 요구사항)
  const badge = attributionBadge(attributionProvider(settings), 'color')
  if (badge) {
    attribution.replaceChildren(badge)
    attribution.classList.remove('hidden')
  }
}
void init()

const hideSelection = $<HTMLInputElement>('hideSelection')
const siteStatus = $('siteStatus')
let siteTabId: number | undefined
async function initSiteSettings() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    if (tab?.id == null) return
    const site = await chrome.tabs.sendMessage(tab.id, { type: 'site:get' } satisfies PageMessage)
    if (!site?.host || site.error) throw new Error('사이트 정보를 가져올 수 없습니다.')
    siteTabId = tab.id
    hideSelection.checked = site.hidden
    hideSelection.disabled = false
    siteStatus.textContent = site.host
  } catch {
    siteStatus.textContent = '이 페이지에서는 사이트 설정을 사용할 수 없습니다.'
  }
}
void initSiteSettings()
hideSelection.addEventListener('change', async () => {
  if (siteTabId == null) return
  hideSelection.disabled = true
  try {
    const response = await chrome.tabs.sendMessage(siteTabId, {
      type: 'site:selection', hidden: hideSelection.checked,
    } satisfies PageMessage)
    if (!response?.ok) throw new Error('저장 실패')
    siteStatus.textContent = '사이트 설정을 저장했습니다.'
  } catch {
    hideSelection.checked = !hideSelection.checked
    siteStatus.textContent = '저장하지 못했습니다. 페이지를 새로고침한 뒤 다시 시도하세요.'
  } finally {
    hideSelection.disabled = false
  }
})

// 대상 언어 변경 시 기본값으로 저장
targetSel.addEventListener('change', async () => {
  const value = targetSel.value
  await updateSettings((settings) => { settings.targetLang = value })
})

function showResult(text: string, { isError = false, copyable = false } = {}) {
  result.textContent = text
  result.classList.toggle('error', isError)
  resultWrap.classList.toggle('has-result', copyable)
}

copyBtn.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(result.textContent ?? '')
    copyLabel.textContent = '복사됨 ✓'
    setTimeout(() => (copyLabel.textContent = '복사'), 1200)
  } catch {
    copyLabel.textContent = '복사 실패'
    setTimeout(() => (copyLabel.textContent = '복사'), 1200)
  }
})

$<HTMLButtonElement>('translate').addEventListener('click', async () => {
  const text = input.value.trim()
  if (!text) return
  showResult('번역 중…')
  try {
    const settings = await getSettings()
    const res = await translate(
      { text: [text], source: settings.sourceLang, target: targetSel.value },
      settings,
    )
    const out = res.translations[0] ?? ''
    showResult(out, { copyable: out.length > 0 })
    if (out) {
      void addHistory({
        time: Date.now(),
        source: text,
        translated: out,
        sourceLang: settings.sourceLang,
        detectedSource: res.detectedSource,
        target: targetSel.value,
        ...historyProvider(settings),
      })
    }
  } catch (e) {
    showResult(e instanceof Error ? e.message : String(e), { isError: true })
  }
})

async function sendToPage(msg: PageMessage) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  if (tab?.id == null) return
  try {
    await chrome.tabs.sendMessage(tab.id, msg)
  } catch {
    showResult('이 페이지에서는 실행할 수 없습니다 (내부 페이지일 수 있음).', { isError: true })
  }
}

$<HTMLButtonElement>('translatePage').addEventListener('click', () => {
  void sendToPage({ type: 'page:translate' })
  window.close()
})
$<HTMLButtonElement>('restorePage').addEventListener('click', () => {
  void sendToPage({ type: 'page:restore' })
  window.close()
})
$<HTMLAnchorElement>('openOptions').addEventListener('click', () => chrome.runtime.openOptionsPage())

// ── 번역 이력 ──────────────────────────────────────────────
const historyPanel = $<HTMLDivElement>('historyPanel')
const historyList = $<HTMLDivElement>('historyList')
const langLabel = (code: string) =>
  code === 'auto' ? 'auto' : (LANGUAGES.find((l) => l.code === code)?.label ?? code)

function renderHistory(entries: HistoryEntry[]) {
  historyList.textContent = ''
  if (entries.length === 0) {
    const empty = document.createElement('div')
    empty.className = 'hist-empty'
    empty.textContent = '아직 번역 이력이 없습니다.'
    historyList.appendChild(empty)
    return
  }
  for (const e of entries) {
    const item = document.createElement('div')
    item.className = 'hist-item'
    item.title = '클릭하면 위에 불러옵니다'

    const dst = document.createElement('div')
    dst.className = 'hist-dst'
    dst.textContent = e.translated
    const src = document.createElement('div')
    src.className = 'hist-src'
    src.textContent = e.source
    const meta = document.createElement('div')
    meta.className = 'hist-meta'
    meta.textContent = `${langLabel(e.detectedSource ?? e.sourceLang)} → ${langLabel(e.target)} · ${
      e.provider === 'ai' ? e.aiModel?.label ?? 'AI 모델'
        : e.provider === 'llm' ? 'LLM (OpenAI 호환)' : PROVIDER_LABELS[e.provider]
    }`

    item.append(dst, src, meta)
    // 항목 클릭 → 원문·번역을 상단으로 불러오기
    item.addEventListener('click', () => {
      input.value = e.source
      targetSel.value = e.target
      showResult(e.translated, { copyable: e.translated.length > 0 })
      historyPanel.classList.add('hidden')
    })
    historyList.appendChild(item)
  }
}

async function toggleHistory() {
  const willShow = historyPanel.classList.contains('hidden')
  if (willShow) renderHistory(await getHistory())
  historyPanel.classList.toggle('hidden')
}

$<HTMLAnchorElement>('toggleHistory').addEventListener('click', () => void toggleHistory())
$<HTMLAnchorElement>('clearHistory').addEventListener('click', async () => {
  await clearHistory()
  renderHistory([])
})
