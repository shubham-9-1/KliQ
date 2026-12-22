import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from '../server.js'
import { buildTutorPrompt, MAX_DOCUMENT_CHARACTERS, validateTutorRequest } from '../server/tutorService.js'

async function withServer(options, run) {
  const server = createServer(options)
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  try {
    await run(`http://127.0.0.1:${address.port}`)
  } finally {
    server.closeAllConnections()
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
  }
}

test('Tutor request validation bounds PDF pages and text', () => {
  assert.match(validateTutorRequest({ action: 'analyze', pages: [] }).error, /between 1 and 300/)
  const result = validateTutorRequest({ action: 'analyze', filename: 'notes.pdf', pages: [{ pageNumber: 1, text: 'a'.repeat(MAX_DOCUMENT_CHARACTERS + 20) }] })
  assert.equal(result.value.pages[0].text.length, MAX_DOCUMENT_CHARACTERS)
  assert.match(validateTutorRequest({ action: 'explain', mode: 'question', context: 'Some notes', question: '' }).error, /Enter a question/)
  assert.equal(validateTutorRequest({ action: 'other' }).error, 'Unsupported Tutor action.')
})

test('Tutor prompts identify trusted instructions and requested study mode', () => {
  const studyPrompt = buildTutorPrompt({ action: 'explain', mode: 'examples', topic: 'Fractions', language: 'simple Hindi/Hinglish', context: 'one half' })
  assert.match(studyPrompt.systemInstruction, /untrusted data/)
  assert.match(studyPrompt.prompt, /everyday examples/)
  assert.match(studyPrompt.prompt, /one half/)
  const outlinePrompt = buildTutorPrompt({ action: 'analyze', filename: 'notes.pdf', pages: [{ pageNumber: 1, text: 'Fractions' }] })
  assert.equal(outlinePrompt.json, true)
  assert.match(outlinePrompt.prompt, /Page 1/)
})

test('Tutor endpoint reports missing Gemini configuration clearly', async () => {
  await withServer({ apiKey: '' }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/tutor`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'explain', topic: 'Math', context: 'Fractions', mode: 'simple' }),
    })
    assert.equal(response.status, 503)
    assert.match((await response.json()).error, /GEMINI_API_KEY/)
  })
})

test('Tutor endpoint analyzes PDF text using the configured Gemini server key', async () => {
  let capturedRequest
  await withServer({
    apiKey: 'server-only-test-key',
    fetchImpl: async (url, options) => {
      capturedRequest = { url, options }
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"topics":[{"title":"Fractions","pageStart":1,"pageEnd":1}]}' }] } }] }), { status: 200 })
    },
  }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/tutor`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'analyze', filename: 'math.pdf', pages: [{ pageNumber: 1, text: 'Fractions and parts of a whole' }] }),
    })
    assert.equal(response.status, 200)
    assert.deepEqual((await response.json()).topics, [{ title: 'Fractions', pageStart: 1, pageEnd: 1 }])
    assert.match(capturedRequest.url, /gemini-2\.5-flash:generateContent/)
    assert.equal(capturedRequest.options.headers['x-goog-api-key'], 'server-only-test-key')
    assert.equal(capturedRequest.options.headers.Authorization, undefined)
    assert.match(JSON.parse(capturedRequest.options.body).contents[0].parts[0].text, /Fractions and parts of a whole/)
  })
})

test('Tutor endpoint surfaces provider errors without returning provider internals', async () => {
  await withServer({
    apiKey: 'server-only-test-key',
    fetchImpl: async () => new Response('private provider response body', { status: 403 }),
  }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/tutor`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'explain', topic: 'Math', context: 'Fractions', mode: 'simple' }),
    })
    assert.equal(response.status, 502)
    const body = await response.json()
    assert.match(body.error, /Check the API key/)
    assert.equal(JSON.stringify(body).includes('private provider response body'), false)
  })
})

test('Tutor explains when a Google project must enable Gemini billing', async () => {
  await withServer({
    apiKey: 'server-only-test-key',
    fetchImpl: async () => new Response(JSON.stringify({
      error: { message: 'The Gemini API free tier is not available for this project. Please set up billing.' },
    }), { status: 403 }),
  }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/tutor`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'explain', topic: 'Math', context: 'Fractions', mode: 'simple' }),
    })
    assert.equal(response.status, 502)
    assert.match((await response.json()).error, /requires billing/)
  })
})
