import { createServer as createHttpServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildTutorPrompt, validateTutorRequest } from './server/tutorService.js'
import { providerFromEnv } from './server/aiProvider.js'
import { createAiCache, RequestError, runAiAction } from './server/aiService.js'

const projectRoot = path.dirname(fileURLToPath(import.meta.url))
const defaultDistDirectory = path.join(projectRoot, 'dist')
const MAX_BODY_BYTES = 350000
const MAX_AI_BODY_BYTES = 3_500_000
const AI_RATE_LIMIT = 40
const RATE_LIMIT = 12
const RATE_WINDOW_MS = 60_000
const MIME_TYPES = new Map([
  ['.css', 'text/css; charset=utf-8'], ['.html', 'text/html; charset=utf-8'],
  ['.ico', 'image/x-icon'], ['.jpeg', 'image/jpeg'], ['.jpg', 'image/jpeg'],
  ['.js', 'text/javascript; charset=utf-8'], ['.mjs', 'text/javascript; charset=utf-8'], ['.json', 'application/json; charset=utf-8'],
  ['.png', 'image/png'], ['.svg', 'image/svg+xml'], ['.webp', 'image/webp'], ['.woff2', 'font/woff2'],
])

function sendJson(response, status, value) {
  response.writeHead(status, {
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json; charset=utf-8',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
  })
  response.end(JSON.stringify(value))
}

function readJsonBody(request, maxBytes = MAX_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    request.on('data', (chunk) => {
      size += chunk.length
      if (size > maxBytes) {
        if (!rejected) {
          rejected = true
          reject(Object.assign(new Error('Request is too large. Reduce the PDF size or page count.'), { status: 413 }))
        }
        request.resume()
        return
      }
      if (rejected) return
      chunks.push(chunk)
    })
    request.on('end', () => {
      if (rejected) return
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))) } catch { reject(Object.assign(new Error('Request body must be valid JSON.'), { status: 400 })) }
    })
    request.on('error', reject)
    let rejected = false
  })
}

async function generateWithGemini(request, apiKey, model, fetchImpl) {
  const { prompt, systemInstruction, json } = buildTutorPrompt(request)
  const response = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemInstruction }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.25, maxOutputTokens: json ? 4096 : 2048, ...(json ? { responseMimeType: 'application/json' } : {}) },
    }),
    signal: AbortSignal.timeout(60_000),
  })
  if (!response.ok) {
    const providerBody = await response.json().catch(() => null)
    const providerMessage = providerBody?.error?.message
    const error = new Error(`AI provider returned HTTP ${response.status}.`)
    error.status = response.status
    error.providerError = true
    error.billingRequired = response.status === 403 && typeof providerMessage === 'string' && /free tier is not available|set up billing/i.test(providerMessage)
    throw error
  }
  const result = await response.json()
  const text = result.candidates?.[0]?.content?.parts?.map(({ text: part }) => part || '').join('').trim()
  if (!text) throw new Error('AI provider returned no study content.')
  return text
}

function createRateLimiter(limit = RATE_LIMIT) {
  const requests = new Map()
  return (key) => {
    const now = Date.now()
    const active = (requests.get(key) || []).filter((time) => now - time < RATE_WINDOW_MS)
    if (active.length >= limit) {
      requests.set(key, active)
      return false
    }
    active.push(now)
    requests.set(key, active)
    return true
  }
}

async function serveStatic(request, response, distDirectory) {
  let pathname
  try { pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname) } catch {
    response.writeHead(400).end('Invalid URL')
    return
  }
  const root = path.resolve(distDirectory)
  const candidate = path.resolve(root, `.${pathname}`)
  if (candidate !== root && !candidate.startsWith(`${root}${path.sep}`)) {
    response.writeHead(403).end('Forbidden')
    return
  }
  let filename = candidate
  try {
    const info = await stat(filename)
    if (info.isDirectory()) filename = path.join(filename, 'index.html')
  } catch {
    filename = path.join(root, 'index.html')
  }
  try {
    const body = await readFile(filename)
    response.writeHead(200, {
      'Cache-Control': filename.endsWith('index.html') ? 'no-cache' : 'public, max-age=31536000, immutable',
      'Content-Type': MIME_TYPES.get(path.extname(filename).toLowerCase()) || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
    })
    response.end(body)
  } catch {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff' })
    response.end('Production build not found. Run npm run build first.')
  }
}

export function createServer({ apiKey = process.env.GEMINI_API_KEY?.trim(), model = process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash', fetchImpl = fetch, distDirectory = defaultDistDirectory, provider = null } = {}) {
  const allowRequest = createRateLimiter()
  const allowAiRequest = createRateLimiter(AI_RATE_LIMIT)
  const aiProvider = provider || (process.env.AI_PROVIDER?.trim().toLowerCase() === 'openai' ? providerFromEnv() : providerFromEnv({ GEMINI_API_KEY: apiKey || '', GEMINI_MODEL: model }))
  const aiCache = createAiCache()
  return createHttpServer(async (request, response) => {
    if (request.method === 'GET' && request.url === '/api/health') {
      sendJson(response, 200, { configured: aiProvider.configured, provider: aiProvider.label, model: aiProvider.configured ? aiProvider.model : null, capabilities: { research: aiProvider.supportsSearch, ocr: aiProvider.supportsVision } })
      return
    }
    if (request.method === 'POST' && request.url === '/api/ai') {
      if (!allowAiRequest(request.socket.remoteAddress || 'unknown')) {
        sendJson(response, 429, { error: 'Too many AI requests in one minute. Please wait a moment and try again.' })
        return
      }
      try {
        const body = await readJsonBody(request, MAX_AI_BODY_BYTES)
        const result = await runAiAction(body, aiProvider, { fetchImpl, cache: aiCache })
        sendJson(response, 200, result)
      } catch (error) {
        const status = Number.isInteger(error?.status) ? error.status : 500
        if (!(error instanceof RequestError) && !error?.providerError && status >= 500) console.error('AI request failed:', error)
        sendJson(response, status >= 400 && status < 600 ? status : 500, { error: error?.message && (error instanceof RequestError || error?.providerError || status === 413 || status === 400) ? error.message : 'AI request failed. Please try again.' })
      }
      return
    }
    if (request.method === 'POST' && request.url === '/api/tutor') {
      if (!allowRequest(request.socket.remoteAddress || 'unknown')) {
        sendJson(response, 429, { error: 'Too many Tutor requests. Please wait a minute and try again.' })
        return
      }
      if (!apiKey) {
        sendJson(response, 503, { error: 'Gemini is not configured. Add GEMINI_API_KEY to your local .env file and restart the app.' })
        return
      }
      try {
        const body = await readJsonBody(request)
        const validation = validateTutorRequest(body)
        if (validation.error) {
          sendJson(response, 400, { error: validation.error })
          return
        }
        const text = await generateWithGemini(validation.value, apiKey, model, fetchImpl)
        if (validation.value.action === 'analyze') {
          let outline
          try { outline = JSON.parse(text) } catch {
            sendJson(response, 502, { error: 'Tutor could not organize the PDF topics. Try another document or retry.' })
            return
          }
          const lastPage = Math.max(...validation.value.pages.map(({ pageNumber }) => pageNumber))
          const topics = Array.isArray(outline.topics) ? outline.topics.filter((topic) => typeof topic.title === 'string' && topic.title.trim() && Number.isInteger(topic.pageStart) && Number.isInteger(topic.pageEnd) && topic.pageStart >= 1 && topic.pageEnd >= topic.pageStart && topic.pageEnd <= lastPage && validation.value.pages.some(({ pageNumber }) => pageNumber >= topic.pageStart && pageNumber <= topic.pageEnd)).slice(0, 30) : []
          if (!topics.length) {
            sendJson(response, 502, { error: 'Tutor did not find usable topic headings in this PDF. You can still read it page by page.' })
            return
          }
          sendJson(response, 200, { topics })
          return
        }
        sendJson(response, 200, { text })
      } catch (error) {
        const status = Number.isInteger(error?.status) ? error.status : 500
        if (status >= 500) console.error('Tutor request failed:', error.message)
        const message = status === 413 ? error.message
          : status === 400 ? error.message
            : status === 429 ? 'Gemini request limit reached. Please wait and try again.'
              : status === 403 ? error.billingRequired
                ? 'Gemini is configured, but this Google project requires billing. Enable billing for the API-key project in Google AI Studio, then retry.'
                : 'Gemini rejected the request. Check the API key and enable Gemini API access for its Google project.'
                : status === 404 ? 'The configured Gemini model was not found. Check GEMINI_MODEL.'
                  : status === 503 ? 'Gemini is temporarily unavailable. Please try again shortly.'
                    : status === 500 ? 'Tutor service could not reach Gemini. Check your network and try again.'
                      : 'Tutor request failed. Please try again.'
        sendJson(response, error.providerError || status >= 500 ? 502 : status, { error: message })
      }
      return
    }
    if (request.method === 'GET' || request.method === 'HEAD') {
      if (request.method === 'HEAD') {
        response.writeHead(200).end()
        return
      }
      await serveStatic(request, response, distDirectory)
      return
    }
    sendJson(response, 404, { error: 'Route not found.' })
  })
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const host = process.env.HOST || '127.0.0.1'
  const port = Number.parseInt(process.env.PORT || '3001', 10)
  const server = createServer()
  server.listen(port, host, () => console.log(`KliQ Tutor API listening at http://${host}:${port}`))
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(() => process.exit(0)))
}
