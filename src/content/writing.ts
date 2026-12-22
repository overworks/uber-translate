import { translate } from '../lib/translate-client'
import { attributionProvider, DEFAULT_SETTINGS, getSettings, onSettingsChanged } from '../lib/settings'
import { LANGUAGES } from '../lib/languages'
import { attributionBadge } from '../lib/attribution'

type Editor = HTMLInputElement | HTMLTextAreaElement | HTMLElement
const HOST_ID = 'uber-translate-writing'
let currentEditor: Editor | null = null
let host: HTMLDivElement | null = null
let panelOpen = false
let generation = 0
let writingSettings = DEFAULT_SETTINGS.writing

function getEditor(target: EventTarget | null): Editor | null {
  if (!(target instanceof HTMLElement)) return null
  if (target instanceof HTMLTextAreaElement) return target.disabled || target.readOnly ? null : target
  if (target instanceof HTMLInputElement) {
    return ['text', 'search'].includes(target.type) && !target.disabled && !target.readOnly ? target : null
  }
  if (!target.isContentEditable) return null
  let editor = target
  while (editor.parentElement?.isContentEditable) editor = editor.parentElement
  return editor
}

function isTextControl(editor: Editor): editor is HTMLInputElement | HTMLTextAreaElement {
  return editor instanceof HTMLInputElement || editor instanceof HTMLTextAreaElement
}

function textOf(editor: Editor): string {
  return isTextControl(editor) ? editor.value : editor.innerText
}

function snapshot(editor: Editor): string {
  return isTextControl(editor) ? editor.value : editor.innerHTML
}

function ensureUi(): ShadowRoot {
  if (host) return host.shadowRoot!
  host = document.createElement('div')
  host.id = HOST_ID
  host.style.cssText = 'all:initial;position:fixed;right:16px;bottom:16px;z-index:2147483647;'
  const shadow = host.attachShadow({ mode: 'open' })
  const style = document.createElement('style')
  style.textContent = `
    :host { all: initial; }
    * { box-sizing: border-box; }
    button, select, textarea { font: inherit; }
    button { cursor: pointer; border: 1px solid #7777c9; border-radius: 8px; padding: 7px 12px;
      background: #5b5bd6; color: white; white-space: nowrap; }
    button:disabled { opacity: .5; cursor: default; }
    button:focus-visible, select:focus-visible, textarea:focus-visible { outline: 2px solid #b3b3ff; outline-offset: 2px; }
    .trigger, .panel { font: 400 13px/1.5 system-ui, sans-serif; }
    .panel { width: min(420px, calc(100vw - 32px)); max-height: calc(100vh - 32px); overflow: auto;
      padding: 16px; border: 1px solid #555; border-radius: 12px; background: #191b22; color: #e9eaee;
      box-shadow: 0 8px 32px #0006; }
    header, .actions { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
    header { justify-content: space-between; }
    h2 { font-size: 15px; margin: 0; }
    label { display: block; margin-top: 12px; }
    select, textarea { width: 100%; margin-top: 4px; border: 1px solid #666; border-radius: 6px;
      background: #242630; color: #e9eaee; padding: 8px; }
    textarea { min-height: 90px; resize: vertical; }
    .note, .status { margin: 10px 0; }
    .note { color: #b6b8c4; font-size: 12px; }
    .badge { margin-top: 12px; }
  `
  shadow.appendChild(style)
  document.documentElement.appendChild(host)
  return shadow
}

function close() {
  generation++
  panelOpen = false
  if (host) {
    host.style.display = 'none'
    for (const child of [...host.shadowRoot!.children]) if (child.tagName !== 'STYLE') child.remove()
  }
}

function clearUi(): ShadowRoot {
  const shadow = ensureUi()
  for (const child of [...shadow.children]) if (child.tagName !== 'STYLE') child.remove()
  host!.style.display = 'block'
  return shadow
}

function showTrigger() {
  if (panelOpen) return
  const editor = currentEditor
  const allowedType = editor instanceof HTMLInputElement
    ? (editor.type === 'search' ? writingSettings.searchInputs : writingSettings.textInputs)
    : editor instanceof HTMLTextAreaElement ? writingSettings.textareas : writingSettings.contentEditable
  if (!editor || !editor.isConnected || !getEditor(editor) || writingSettings.trigger === 'manual' ||
      writingSettings.hiddenSites.includes(location.hostname) || !allowedType ||
      (!writingSettings.showWhenEmpty && !textOf(editor).trim())) {
    close()
    return
  }
  const shadow = clearUi()
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'trigger'
  button.textContent = '입력창 번역'
  button.addEventListener('mousedown', (e) => e.preventDefault())
  button.addEventListener('click', translateCurrentInput)
  shadow.appendChild(button)
}

/** Explicitly translate the entire focused editor; never submit the form. */
export function translateCurrentInput(): void {
  const editor = currentEditor
  if (!editor || !editor.isConnected || !getEditor(editor)) return
  const originalText = textOf(editor)
  const originalSnapshot = snapshot(editor)
  // Retain the actual nodes so undo also restores formatting and attached listeners.
  const originalNodes = isTextControl(editor) ? [] : [...editor.childNodes]
  const originalSelection = isTextControl(editor)
    ? [editor.selectionStart, editor.selectionEnd] as const : null
  const requestId = ++generation
  panelOpen = true
  const shadow = clearUi()
  const panel = document.createElement('section')
  panel.className = 'panel'
  panel.setAttribute('role', 'dialog')
  panel.setAttribute('aria-label', '입력창 번역 미리보기')
  panel.innerHTML = `
    <header><h2>입력창 번역</h2><button type="button" class="close" aria-label="닫기">닫기</button></header>
    <p class="note">입력창 전체 내용을 번역합니다. 적용 전 결과를 확인하세요. 서식 있는 글은 적용 시 일반 텍스트로 바뀝니다.</p>
    <label>작성 대상 언어<select aria-label="작성 대상 언어"></select></label>
    <label>원문<textarea class="original" readonly></textarea></label>
    <label>번역 미리보기<textarea class="preview" readonly></textarea></label>
    <p class="status" role="status" aria-live="polite"></p>
    <div class="actions"><button type="button" class="retry">번역</button><button type="button" class="apply" disabled>입력창에 적용</button><button type="button" class="undo" disabled>되돌리기</button></div>
    <div class="badge"></div>
  `
  shadow.appendChild(panel)
  const select = panel.querySelector('select')!
  for (const lang of LANGUAGES) select.add(new Option(lang.label, lang.code))
  const original = panel.querySelector<HTMLTextAreaElement>('.original')!
  const preview = panel.querySelector<HTMLTextAreaElement>('.preview')!
  const status = panel.querySelector<HTMLElement>('.status')!
  const apply = panel.querySelector<HTMLButtonElement>('.apply')!
  const undo = panel.querySelector<HTMLButtonElement>('.undo')!
  const retry = panel.querySelector<HTMLButtonElement>('.retry')!
  original.value = originalText
  let result = ''
  let appliedSnapshot: string | null = null
  let attempt = 0
  const isCurrent = () => generation === requestId
  panel.querySelector('.close')!.addEventListener('click', close)
  panel.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { close(); editor.focus() }
  })

  async function run() {
    const runId = ++attempt
    apply.disabled = true
    retry.disabled = true
    select.disabled = true
    status.textContent = '번역 중…'
    try {
      if (!originalText.trim()) throw new Error('입력창에 번역할 내용을 입력하세요.')
      const settings = await getSettings()
      const badge = attributionBadge(attributionProvider(settings), 'white')
      panel.querySelector('.badge')!.replaceChildren(...(badge ? [badge] : []))
      const translated = await translate({ text: [originalText], source: 'auto', target: select.value }, settings)
      if (!isCurrent() || runId !== attempt) return
      result = translated.translations[0] ?? ''
      if (!result.trim()) throw new Error('번역 결과가 비어 있습니다.')
      preview.value = result
      apply.disabled = false
      status.textContent = '결과를 확인한 뒤 입력창에 적용하세요.'
    } catch (e) {
      if (isCurrent() && runId === attempt) status.textContent = e instanceof Error ? e.message : String(e)
    } finally {
      if (isCurrent() && runId === attempt) {
        retry.disabled = false
        select.disabled = false
      }
    }
  }

  const replace = (expected: string, text: string, restoring: boolean): string | null => {
    if (!editor.isConnected || !getEditor(editor) || snapshot(editor) !== expected) {
      status.textContent = '입력창 내용이 바뀌었거나 사용할 수 없습니다. 다시 입력창 번역을 실행하세요.'
      return null
    }
    const before = new InputEvent('beforeinput', {
      bubbles: true, composed: true, cancelable: true, inputType: 'insertReplacementText', data: text,
    })
    if (!editor.dispatchEvent(before)) {
      status.textContent = '이 편집기에서는 자동 적용을 허용하지 않습니다. 미리보기의 텍스트를 복사해 사용하세요.'
      return null
    }
    if (!editor.isConnected || snapshot(editor) !== expected) {
      status.textContent = '입력창 내용이 바뀌었습니다. 다시 번역해 주세요.'
      return null
    }
    if (isTextControl(editor)) {
      // Use the native setter so controlled inputs also receive the subsequent input event.
      const prototype = editor instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype
      Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(editor, text)
      if (restoring && originalSelection) editor.setSelectionRange(originalSelection[0], originalSelection[1])
    } else {
      const translatedNodes: Node[] = []
      if (!restoring) {
        text.split(/\r?\n/).forEach((line, index) => {
          if (index) translatedNodes.push(document.createElement('br'))
          translatedNodes.push(document.createTextNode(line))
        })
      }
      editor.replaceChildren(...(restoring ? originalNodes : translatedNodes))
    }
    const writtenSnapshot = snapshot(editor)
    editor.dispatchEvent(new InputEvent('input', {
      bubbles: true, composed: true, inputType: 'insertReplacementText', data: text,
    }))
    return writtenSnapshot
  }

  apply.addEventListener('click', () => {
    const written = replace(originalSnapshot, result, false)
    if (written === null) return
    appliedSnapshot = written
    apply.disabled = true
    retry.disabled = true
    select.disabled = true
    undo.disabled = false
    status.textContent = '적용했습니다. 이 창에서 되돌릴 수 있습니다.'
  })
  undo.addEventListener('click', () => {
    if (appliedSnapshot === null || replace(appliedSnapshot, originalText, true) === null) return
    undo.disabled = true
    apply.disabled = false
    retry.disabled = false
    select.disabled = false
    appliedSnapshot = null
    status.textContent = '원문으로 되돌렸습니다.'
  })
  retry.addEventListener('click', () => void run())
  select.addEventListener('change', () => { apply.disabled = true; void run() })
  void getSettings().then((settings) => {
    if (!isCurrent()) return
    select.value = settings.writingTargetLang
    void run()
  }).catch((e) => { if (isCurrent()) status.textContent = String(e) })
  panel.querySelector<HTMLButtonElement>('.close')!.focus()
}

export function initWriting(): void {
  const updateSettings = (settings: Awaited<ReturnType<typeof getSettings>>) => {
    writingSettings = settings.writing
    showTrigger()
  }
  void getSettings().then(updateSettings)
  onSettingsChanged(updateSettings)
  document.addEventListener('input', (e) => {
    if (host && e.composedPath().includes(host)) return
    currentEditor = getEditor(e.composedPath()[0])
    showTrigger()
  })
  document.addEventListener('focusout', () => {
    setTimeout(() => {
      if (document.activeElement === host || panelOpen) return
      let active = document.activeElement
      while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement
      currentEditor = getEditor(active)
      showTrigger()
    }, 0)
  })
  document.addEventListener('focusin', (e) => {
    if (host && e.composedPath().includes(host)) return
    currentEditor = getEditor(e.composedPath()[0])
    if (currentEditor) showTrigger()
    else if (!panelOpen) close()
  })
  document.addEventListener('contextmenu', (e) => {
    if (host && e.composedPath().includes(host)) return
    currentEditor = getEditor(e.composedPath()[0])
  })
  document.addEventListener('mousedown', (e) => {
    if (host && e.composedPath().includes(host)) return
    if (!getEditor(e.composedPath()[0]) && !panelOpen) close()
  })
}
