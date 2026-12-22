import type { TranslationTarget } from './settings'
import type { TranslateRequest, TranslateResult } from '../providers/types'

/** popup/content → background: 번역 요청 (네트워크 provider 위임) */
export interface TranslateMessage {
  type: 'translate'
  req: TranslateRequest
  target?: TranslationTarget
}
export interface TranslateResponse {
  result?: TranslateResult
  error?: string
}

/** popup/background 컨텍스트 메뉴 → content: 페이지 제어 */
export type PageMessage =
  | { type: 'page:translate' }
  | { type: 'page:restore' }
  | { type: 'selection:translate' }
  | { type: 'writing:translate' }
  | { type: 'site:get' }
  | { type: 'site:selection'; hidden: boolean }

export interface PageResponse {
  ok?: boolean
  error?: string
}
