import { getProvider } from '../providers'
import { getSettings } from '../lib/settings'
import type { PageMessage, TranslateMessage, TranslateResponse } from '../lib/messaging'

// 네트워크 provider 번역 요청 처리 (Google / DeepL / LLM)
chrome.runtime.onMessage.addListener((msg: TranslateMessage, _sender, sendResponse) => {
  if (msg?.type !== 'translate') return
  ;(async () => {
    try {
      const settings = await getSettings()
      const provider = getProvider(settings.activeProvider)
      const result = await provider.translate(msg.req, settings)
      sendResponse({ result } satisfies TranslateResponse)
    } catch (e) {
      sendResponse({ error: e instanceof Error ? e.message : String(e) } satisfies TranslateResponse)
    }
  })()
  return true // 비동기 응답
})

// 우클릭 컨텍스트 메뉴: 선택 번역 및 페이지 번역/복원
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: 'uber-translate-selection',
    title: '선택 텍스트 번역',
    contexts: ['selection'],
  })
  chrome.contextMenus.create({
    id: 'uber-translate-page',
    title: '이 페이지 번역',
    contexts: ['all'],
  })
  chrome.contextMenus.create({
    id: 'uber-translate-restore',
    title: '원문 복원',
    contexts: ['all'],
  })
  chrome.contextMenus.create({
    id: 'uber-translate-writing',
    title: '입력창 번역',
    contexts: ['editable'],
  })
})

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (tab?.id == null) return
  let message: PageMessage
  switch (info.menuItemId) {
    case 'uber-translate-writing':
      message = { type: 'writing:translate' }
      break
    case 'uber-translate-selection':
      message = { type: 'selection:translate' }
      break
    case 'uber-translate-page':
      message = { type: 'page:translate' }
      break
    case 'uber-translate-restore':
      message = { type: 'page:restore' }
      break
    default:
      return
  }
  const frameId = message.type === 'writing:translate' || message.type === 'selection:translate'
    ? info.frameId ?? 0 : 0
  chrome.tabs.sendMessage(tab.id, message, { frameId }).catch(() => {})
})
