/// <reference types="node" />

import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { providers, generatedAt } from '@opencode-ai/models/snapshot'
import type { Plugin } from 'vite'
import type { ModelMetadataSnapshot } from '../src/lib/model-metadata'

const nativeIds = new Set(['openai', 'anthropic', 'google'])
const specialized = new Set(['embedding', 'reranking', 'decision', 'transcription', 'speech', 'realtime', 'image', 'video'])
const moduleId = 'virtual:ai-model-metadata-path'
const fileName = 'model-metadata.json'

export function modelMetadata(): Plugin {
  const models: ModelMetadataSnapshot['models'] = {}
  const baseUrls: ModelMetadataSnapshot['baseUrls'] = { 'https://api.openai.com/v1': 'openai' }
  for (const [key, provider] of Object.entries(providers)) {
    const url = provider.api && URL.canParse(provider.api) ? new URL(provider.api) : undefined
    if (!nativeIds.has(key) && url?.protocol !== 'https:') continue
    if (url?.protocol === 'https:') {
      const base = url.href.replace(/\/+$/, '')
      baseUrls[base] = Object.hasOwn(baseUrls, base) && baseUrls[base] !== key ? null : key
    }
    models[key] = Object.fromEntries(Object.entries(provider.models).map(([modelId, model]) => [modelId, {
      name: model.name,
      supportsText: (!model.type || !specialized.has(model.type))
        && model.modalities.input.includes('text') && model.modalities.output.includes('text'),
      structuredOutput: model.structured_output,
    }]))
  }
  const source = JSON.stringify({ models, baseUrls, generatedAt })

  return {
    name: 'uber-translate-model-metadata',
    resolveId(id) { if (id === moduleId) return '\0' + id },
    load(id) { if (id === '\0' + moduleId) return `export default ${JSON.stringify(fileName)}` },
    configureServer(server) {
      server.middlewares.use(`/${fileName}`, (_request, response) => {
        response.setHeader('Content-Type', 'application/json; charset=utf-8')
        response.end(source)
      })
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName, source })
      const snapshot = createRequire(import.meta.url).resolve('@opencode-ai/models/snapshot')
      this.emitFile({
        type: 'asset',
        fileName: 'licenses/models.dev.txt',
        source: readFileSync(new URL('../LICENSE', pathToFileURL(snapshot))),
      })
    },
  }
}
