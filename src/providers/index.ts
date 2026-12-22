import type { ProviderId } from '../lib/settings'
import type { TranslationProvider } from './types'
import { builtinProvider } from './builtin'
import { googleProvider } from './google'
import { deeplProvider } from './deepl'
import { libreTranslateProvider } from './libretranslate'

const registry: Record<ProviderId, TranslationProvider> = {
  builtin: builtinProvider,
  google: googleProvider,
  deepl: deeplProvider,
  libretranslate: libreTranslateProvider,
}

export function getProvider(id: ProviderId): TranslationProvider {
  const p = registry[id]
  if (!p) throw new Error(`알 수 없는 번역 provider: ${id}`)
  return p
}
