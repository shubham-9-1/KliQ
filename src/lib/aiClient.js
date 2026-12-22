// Browser client for the local KliQ AI server (/api/ai). The API key never
// reaches the browser; every call goes through server.js.

let healthPromise = null
const activeRequests = new Map()

export function getAiHealth(force = false) {
  if (!healthPromise || force) {
    healthPromise = fetch('/api/health', { signal: AbortSignal.timeout(8000) })
      .then((response) => response.json())
      .then((result) => ({ reachable: true, configured: Boolean(result.configured), provider: result.provider || 'AI', model: result.model || null, research: Boolean(result.capabilities?.research), ocr: Boolean(result.capabilities?.ocr) }))
      .catch(() => ({ reachable: false, configured: false, provider: 'AI', model: null, research: false, ocr: false }))
  }
  return healthPromise
}

export async function callAi(action, payload = {}, { signal } = {}) {
  // Buttons in several learning modes can be clicked again while React is
  // updating. Coalesce identical requests so one answer serves them all.
  const requestKey = signal ? null : JSON.stringify({ action, ...payload })
  if (requestKey && activeRequests.has(requestKey)) return activeRequests.get(requestKey)
  const request = postAi(action, payload, signal)
  if (requestKey) {
    activeRequests.set(requestKey, request)
    request.then(() => activeRequests.delete(requestKey), () => activeRequests.delete(requestKey))
  }
  return request
}

async function postAi(action, payload, signal) {
  let response
  try {
    response = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ...payload }),
      // Do not leave a learning tab appearing frozen for two and a half
      // minutes. The server has its own provider timeout as a second guard.
      signal: signal || AbortSignal.timeout(90_000),
    })
  } catch (error) {
    if (error?.name === 'TimeoutError') throw new Error('The AI took too long to respond. Please try again.')
    if (error?.name === 'AbortError') throw error
    throw new Error('The KliQ server is not running. Start it with "npm run dev" and try again.')
  }
  const result = await response.json().catch(() => null)
  if (!response.ok) throw new Error(result?.error || `AI request failed (${response.status}).`)
  return result
}
