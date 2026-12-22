import assert from 'node:assert/strict'
import test from 'node:test'
import { createServer } from 'vite'

const vite = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, ws: false }, appType: 'custom' })
const [{ translateWithAi }, { listAiModels }, { normalizeSettings }] = await Promise.all([
  vite.ssrLoadModule('/src/providers/ai-translate.ts'),
  vite.ssrLoadModule('/src/providers/ai-catalog.ts'),
  vite.ssrLoadModule('/src/lib/settings.ts'),
])
test.after(() => vite.close())

const model = { id: 'model', remoteId: 'test-model', prompt: 'Translate {{source}} into {{target}}.' }
const request = { text: ['Hello', 'Goodbye'], source: 'en', target: 'ko' }
const korean = ['안녕하세요', '안녕히 가세요']
const config = (driver) => ({
  id: 'provider', name: driver, driver, apiKey: 'test-key', baseUrl: 'http://localhost:11434', models: [model],
})
const json = (value, status = 200) => Response.json(value, { status })

function response(driver, text) {
  switch (driver) {
    case 'openai':
      return {
        id: 'response', created_at: 1, model: model.remoteId, status: 'completed',
        output: [{ id: 'msg', type: 'message', role: 'assistant', content: [{ type: 'output_text', text, annotations: [] }] }],
        usage: { input_tokens: 1, output_tokens: 1 },
      }
    case 'anthropic':
      return {
        id: 'msg', type: 'message', role: 'assistant', model: model.remoteId, content: [{ type: 'text', text }],
        stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 },
      }
    case 'gemini':
      return { candidates: [{ content: { role: 'model', parts: [{ text }] }, finishReason: 'STOP' }] }
    case 'ollama':
      return { model: model.remoteId, created_at: '2026-01-01T00:00:00Z', done: true, done_reason: 'stop',
        message: { role: 'assistant', content: text }, prompt_eval_count: 1, eval_count: 1 }
    default:
      return { choices: [{ message: { role: 'assistant', content: text }, finish_reason: 'stop' }] }
  }
}

for (const [driver, path, auth, hasSchema] of [
  ['openai', '/v1/responses', 'authorization', (body) => body.text?.format?.type === 'json_schema' && body.store === false],
  ['anthropic', '/v1/messages', 'x-api-key', (body) => body.output_config?.format?.type === 'json_schema'],
  ['gemini', '/v1beta/models/test-model:generateContent', 'x-goog-api-key', (body) => Boolean(
    body.generationConfig?.responseSchema ?? body.generationConfig?.responseJsonSchema ?? body.generationConfig?.responseFormat?.text?.schema)],
  ['ollama', '/api/chat', 'authorization', (body) => body.format?.properties?.translations?.type === 'array' && body.stream === false],
  ['compatible', '/chat/completions', 'authorization', (body) => body.response_format == null],
]) {
  test(`${driver} sends model-specific authenticated requests and parses translations`, async (t) => {
    const requests = []
    t.mock.method(globalThis, 'fetch', async (url, init) => {
      const body = JSON.parse(init.body)
      assert.equal(new URL(url).pathname, path)
      assert.match(new Headers(init.headers).get(auth), /test-key/)
      requests.push(body)
      return json(response(driver, requests.length > 1 ? korean[0] :
        JSON.stringify(driver === 'compatible' ? korean : { translations: korean })))
    })
    assert.deepEqual(await translateWithAi(request, config(driver), model), { translations: korean })
    assert.equal(requests.length, 1)
    assert.ok(hasSchema(requests[0]), JSON.stringify(requests[0]))
    assert.match(JSON.stringify(requests[0]), /Translate en into ko/)
    assert.deepEqual(await translateWithAi({ ...request, text: request.text.slice(0, 1) }, config(driver), model), { translations: korean.slice(0, 1) })
  })
}

test('structured output fallback is scoped to unsupported schema errors', async (t) => {
  const bodies = []
  t.mock.method(globalThis, 'fetch', async (_url, init) => {
    const body = JSON.parse(init.body)
    bodies.push(body)
    if (bodies.length === 1) return json({ error: { message: 'JSON schema is not supported for this model', type: 'invalid_request_error' } }, 400)
    return json(response('openai', JSON.stringify(korean)))
  })
  assert.deepEqual(await translateWithAi(request, config('openai'), model), { translations: korean })
  assert.equal(bodies.length, 2)
  assert.equal(bodies[0].text.format.type, 'json_schema')
  assert.notEqual(bodies[1].text?.format?.type, 'json_schema')
})

test('invalid batch retries each item and retains input order', async (t) => {
  let calls = 0
  t.mock.method(globalThis, 'fetch', async (_url, init) => {
    calls++
    const body = JSON.parse(init.body)
    const input = JSON.stringify(body.messages)
    return json(response('compatible', calls === 1 ? '["wrong length"]' : input.includes('Goodbye') ? korean[1] : korean[0]))
  })
  assert.deepEqual(await translateWithAi(request, config('compatible'), model), { translations: korean })
  assert.equal(calls, 3)
})

test('authentication errors do not retry', async (t) => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => json({ error: { message: 'Unauthorized', type: 'authentication_error' } }, 401))
  await assert.rejects(translateWithAi(request, config('openai'), model), /HTTP 401/)
  assert.equal(fetchMock.mock.callCount(), 1)
})

test('Gemini paginates and distinguishes generation endpoint support', async (t) => {
  t.mock.method(globalThis, 'fetch', async (input) => {
    const url = new URL(input)
    if (url.searchParams.get('pageToken') === 'second') return json({ models: [{ name: 'models/embed', supportedGenerationMethods: ['embedContent'] }] })
    return json({ nextPageToken: 'second', models: [{ name: 'models/gemini', displayName: 'Gemini Test', supportedGenerationMethods: ['generateContent'] }] })
  })
  const models = await listAiModels(config('gemini'))
  assert.deepEqual(models.map(({ id, supportsText }) => [id, supportsText]), [['gemini', true], ['embed', false]])
})

test('legacy migration preserves credentials, model, prompt and active target', () => {
  const settings = normalizeSettings({ activeProvider: 'llm', llm: { baseUrl: 'http://localhost:1234/v1', apiKey: 'old', model: 'local', prompt: 'custom' } })
  assert.deepEqual(settings.activeTarget, { type: 'ai', providerId: 'legacy-openai-compatible', modelId: 'legacy-model' })
  assert.equal(settings.aiProviders[0].apiKey, 'old')
  assert.equal(settings.aiProviders[0].models[0].remoteId, 'local')
  assert.equal(settings.aiProviders[0].models[0].prompt, 'custom')
  assert.deepEqual(normalizeSettings(settings), settings)
  assert.equal(Object.hasOwn(settings, 'llm'), false)
  assert.equal(normalizeSettings({ activeProvider: 'builtin', llm: { model: 'gpt-4o-mini' } }).aiProviders.length, 0)
  settings.aiProviders = []
  assert.deepEqual(normalizeSettings(settings).activeTarget, { type: 'service', id: 'builtin' })
})
