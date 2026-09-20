import { initSelection, translateCurrentSelection } from './selection'
import { translatePage, restorePage } from './fullpage'
import type { PageMessage, PageResponse } from '../lib/messaging'
import { getHiddenSelectionSites, setSelectionHidden } from '../lib/site-settings'
import { initWriting, translateCurrentInput } from './writing'

initSelection()
initWriting()

chrome.runtime.onMessage.addListener((msg: PageMessage, _sender, sendResponse) => {
  switch (msg?.type) {
    case 'site:get':
      getHiddenSelectionSites()
        .then((sites) => sendResponse({ host: location.hostname, hidden: sites.includes(location.hostname) }))
        .catch((e) => sendResponse({ error: String(e) }))
      return true
    case 'site:selection':
      setSelectionHidden(location.hostname, msg.hidden)
        .then(() => sendResponse({ ok: true }))
        .catch((e) => sendResponse({ error: String(e) }))
      return true
    case 'writing:translate':
      translateCurrentInput()
      sendResponse({ ok: true } satisfies PageResponse)
      return
    case 'page:translate':
      translatePage()
        .then(() => sendResponse({ ok: true } satisfies PageResponse))
        .catch((e) => sendResponse({ error: String(e?.message ?? e) } satisfies PageResponse))
      return true // 비동기
    case 'page:restore':
      restorePage()
      sendResponse({ ok: true } satisfies PageResponse)
      return
    case 'selection:translate':
      translateCurrentSelection()
      sendResponse({ ok: true } satisfies PageResponse)
      return
  }
})
