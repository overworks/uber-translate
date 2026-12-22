import { APICallError, NoObjectGeneratedError, Output, generateText } from 'ai'
import { createOpenAI } from '@ai-sdk/openai'
import { createAnthropic } from '@ai-sdk/anthropic'
import { createGoogle } from '@ai-sdk/google'
import { createOpenAICompatible } from '@ai-sdk/openai-compatible'
import { createOllama } from 'ollama-ai-provider-v2'
import { z } from 'zod'
import { AI_DRIVERS, aiBaseUrl, type AiModel, type AiProvider } from '../lib/ai-settings'
import type { TranslateRequest, TranslateResult } from './types'

const batchSchema = z.object({ translations: z.array(z.string()) })

function languageModel(provider: AiProvider, model: AiModel) {
  const baseURL = aiBaseUrl(provider)
  const apiKey = provider.apiKey
  switch (provider.driver) {
    case 'openai':
      return createOpenAI({ baseURL, apiKey }).responses(model.remoteId)
    case 'anthropic':
      return createAnthropic({ baseURL, apiKey })(model.remoteId)
    case 'gemini':
      return createGoogle({ baseURL, apiKey })(model.remoteId)
    case 'ollama':
      return createOllama({
        baseURL: `${baseURL}/api`,
        headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : undefined,
      })(model.remoteId)
    case 'compatible':
      return createOpenAICompatible({
        name: 'openai-compatible', baseURL, apiKey: apiKey || undefined,
      }).chatModel(model.remoteId)
  }
}

function parseBatch(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const start = text.indexOf('[')
  const end = text.lastIndexOf(']')
  try {
    return JSON.parse(fenced?.[1] ?? (start >= 0 && end > start ? text.slice(start, end + 1) : text))
  } catch {
    return undefined
  }
}

function validBatch(value: unknown, length: number): value is string[] {
  return Array.isArray(value) && value.length === length
    && value.every((item) => typeof item === 'string' && item.trim().length > 0)
}

function unsupportedSchema(error: unknown): boolean {
  if (!APICallError.isInstance(error) || ![400, 422, 501].includes(error.statusCode ?? 0)) return false
  const detail = `${error.message} ${error.responseBody ?? ''}`
  return /json.schema|json mode|structured.output|response.?format|response.?schema|output.?config|output.?format|text\.format|\bformat\b/i.test(detail)
    && /not support|unsupported|not available|not enabled|unknown (field|parameter)|unrecognized|extra inputs/i.test(detail)
}

function contentRefused(): Error {
  return new Error('AI 프로바이더가 번역 요청을 거부했습니다.')
}

export async function translateWithAi(
  req: TranslateRequest, provider: AiProvider, registeredModel: AiModel,
): Promise<TranslateResult> {
  if (!req.text.length) return { translations: [] }
  const model = languageModel(provider, registeredModel)
  const instructions = registeredModel.prompt.trim()
    ? registeredModel.prompt
      .replace(/\{\{\s*target\s*\}\}/gi, () => req.target)
      .replace(/\{\{\s*source\s*\}\}/gi, () => req.source ?? 'auto')
    : `You are a professional translation engine. Translate the user's content into ${req.target}. Output ONLY the translation. Preserve inline whitespace.`

  const options = {
    model, instructions, maxRetries: 0,
    temperature: provider.driver === 'compatible' ? 0 : undefined,
    maxOutputTokens: provider.driver === 'anthropic' ? 4096 : undefined,
    providerOptions: {
      openai: { store: false },
      anthropic: { structuredOutputMode: 'outputFormat' },
    },
  }
  const requestText = async (prompt: string) => {
    const result = await generateText({ ...options, prompt })
    if (result.finishReason === 'content-filter') throw contentRefused()
    return result.finishReason === 'length' ? '' : result.text.trim()
  }
  const translateOne = async (text: string) => {
    const result = await requestText(text)
    if (!result) throw new Error('AI 모델에서 완전한 번역을 받지 못했습니다.')
    return result
  }

  try {
    if (req.text.length === 1) return { translations: [await translateOne(req.text[0])] }
    const input = `Translate each string in the input JSON array into ${req.target}, in the same order.\n${JSON.stringify(req.text)}`
    let useJsonPrompt = provider.driver === 'compatible'
    if (!useJsonPrompt) {
      try {
        const result = await generateText({
          ...options,
          prompt: `${input}\nReturn a JSON object with a translations array containing one string per input.`,
          output: Output.object({ schema: batchSchema }),
        })
        if (result.finishReason === 'content-filter') throw contentRefused()
        if (result.finishReason !== 'length' && validBatch(result.output.translations, req.text.length)) {
          return { translations: result.output.translations }
        }
      } catch (error) {
        if (unsupportedSchema(error)) useJsonPrompt = true
        else if (NoObjectGeneratedError.isInstance(error)) {
          if (error.finishReason === 'content-filter') throw contentRefused()
        } else throw error
      }
    }
    if (useJsonPrompt) {
      const text = await requestText(`${input}\nReturn ONLY a JSON array of strings, one for each input.`)
      const parsed = parseBatch(text)
      if (validBatch(parsed, req.text.length)) return { translations: parsed }
    }
    const translations: string[] = []
    for (let offset = 0; offset < req.text.length; offset += 4) {
      translations.push(...await Promise.all(req.text.slice(offset, offset + 4).map(translateOne)))
    }
    return { translations }
  } catch (error) {
    if (APICallError.isInstance(error)) {
      throw new Error(`${AI_DRIVERS[provider.driver].label} 번역 요청 실패${error.statusCode ? ` (HTTP ${error.statusCode})` : ''}. 연결 정보와 모델을 확인하세요.`, { cause: error })
    }
    throw error
  }
}
