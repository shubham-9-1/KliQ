// LLM provider adapters. Gemini is the default; any OpenAI-compatible endpoint
// (OpenAI, Groq, OpenRouter, a local Ollama or LM Studio server) can be used
// instead by setting AI_PROVIDER=openai and the OPENAI_* variables.

export class ProviderError extends Error {
  constructor(message, status = 502, extra = {}) {
    super(message)
    this.status = status
    this.providerError = true
    Object.assign(this, extra)
  }
}

export function providerFromEnv(env = process.env) {
  const kind = (env.AI_PROVIDER || '').trim().toLowerCase() === 'openai' ? 'openai' : 'gemini'
  if (kind === 'openai') {
    return {
      kind,
      label: 'OpenAI-compatible',
      apiKey: (env.OPENAI_API_KEY || '').trim(),
      baseUrl: (env.OPENAI_BASE_URL || 'https://api.openai.com/v1').trim().replace(/\/$/, ''),
      model: (env.OPENAI_MODEL || 'gpt-4o-mini').trim(),
      // A local server such as Ollama needs no key.
      configured: Boolean((env.OPENAI_API_KEY || '').trim() || /localhost|127\.0\.0\.1/.test(env.OPENAI_BASE_URL || '')),
      supportsSearch: false,
      supportsVision: (env.OPENAI_VISION || '').trim() === 'true',
    }
  }
  const apiKey = (env.GEMINI_API_KEY || '').trim()
  return { kind, label: 'Google Gemini', apiKey, model: (env.GEMINI_MODEL || 'gemini-2.5-flash').trim(), configured: Boolean(apiKey), supportsSearch: true, supportsVision: true }
}

function mapHttpError(status, providerMessage) {
  if (status === 403 && /free tier is not available|set up billing|billing/i.test(providerMessage || '')) {
    return new ProviderError('Your AI key is valid, but its Google project needs billing enabled before Gemini will answer. Enable billing in Google AI Studio, or set AI_PROVIDER=openai to use another provider (a local Ollama server works without a key).', 403, { billingRequired: true })
  }
  if (status === 401 || status === 403) return new ProviderError('The AI provider rejected the API key. Check the key in your .env file.', status)
  if (status === 404) return new ProviderError('The configured AI model was not found. Check the model name in your .env file.', status)
  if (status === 429) return new ProviderError('The AI provider rate limit was reached. Wait a minute and try again.', status)
  if (status >= 500) return new ProviderError('The AI provider is temporarily unavailable. Try again shortly.', 503)
  return new ProviderError(`The AI provider returned HTTP ${status}.`, 502)
}

async function readError(response) {
  const body = await response.json().catch(() => null)
  return body?.error?.message || (typeof body?.error === 'string' ? body.error : '')
}

export async function generate(provider, { action = '', system, prompt, json = false, search = false, image = null, temperature = 0.3, maxTokens = 4096, history = [] }, fetchImpl = fetch) {
  if (!provider.configured) throw new ProviderError('AI is not configured. Add GEMINI_API_KEY (or the OPENAI_* settings) to .env and restart KliQ.', 503)
  if (search && !provider.supportsSearch) throw new ProviderError('Web research needs Google Gemini (Grounding with Google Search). The current provider cannot search the web.', 501)
  if (image && !provider.supportsVision) throw new ProviderError('OCR for scanned pages needs a vision-capable model. Use Gemini or set OPENAI_VISION=true for a vision model.', 501)

  let response
  try {
    if (provider.kind === 'gemini') {
      const contents = [
        ...history.map((turn) => ({ role: turn.role === 'tutor' ? 'model' : 'user', parts: [{ text: turn.text }] })),
        { role: 'user', parts: [...(image ? [{ inline_data: { mime_type: 'image/jpeg', data: image } }] : []), { text: prompt }] },
      ]
      response = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(provider.model)}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': provider.apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents,
          ...(search ? { tools: [{ google_search: {} }] } : {}),
          generationConfig: { temperature, maxOutputTokens: maxTokens, ...(json && !search ? { responseMimeType: 'application/json' } : {}) },
        }),
        signal: AbortSignal.timeout(90_000),
      })
    } else {
      const userContent = image ? [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${image}` } }] : prompt
      // Local CPU-only models can take several minutes to finish a 6k-token
      // lesson. Keep interactive text modes short enough for the UI timeout;
      // JSON actions such as outlines and tests keep their normal allowance.
      const localOllama = /localhost|127\.0\.0\.1/.test(provider.baseUrl)
      const interactiveAction = ['explain', 'revision', 'teacher', 'research', 'podcast'].includes(action)
      const outputTokens = localOllama && interactiveAction ? Math.min(maxTokens, 900) : maxTokens
      response = await fetchImpl(`${provider.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(provider.apiKey ? { Authorization: `Bearer ${provider.apiKey}` } : {}) },
        body: JSON.stringify({
          model: provider.model,
          temperature,
          max_tokens: outputTokens,
          ...(json ? { response_format: { type: 'json_object' } } : {}),
          messages: [{ role: 'system', content: system }, ...history.map((turn) => ({ role: turn.role === 'tutor' ? 'assistant' : 'user', content: turn.text })), { role: 'user', content: userContent }],
        }),
        signal: AbortSignal.timeout(120_000),
      })
    }
  } catch (error) {
    if (error?.name === 'TimeoutError') throw new ProviderError('The AI provider took too long to respond. Try again.', 504)
    throw new ProviderError('KliQ could not reach the AI provider. Check your network connection.', 502)
  }
  if (!response.ok) throw mapHttpError(response.status, await readError(response))
  const result = await response.json().catch(() => null)
  if (provider.kind === 'gemini') {
    const candidate = result?.candidates?.[0]
    const output = candidate?.content?.parts?.map(({ text }) => text || '').join('').trim()
    if (!output) throw new ProviderError(candidate?.finishReason === 'SAFETY' ? 'The AI provider declined to answer this request.' : 'The AI provider returned an empty answer. Try again.', 502)
    const chunks = candidate?.groundingMetadata?.groundingChunks || []
    const sources = chunks.map((chunk) => chunk?.web).filter((web) => web?.uri).map(({ uri, title }) => ({ uri, title: title || uri }))
    return { text: output, sources, queries: candidate?.groundingMetadata?.webSearchQueries || [] }
  }
  const output = result?.choices?.[0]?.message?.content?.trim()
  if (!output) throw new ProviderError('The AI provider returned an empty answer. Try again.', 502)
  return { text: output, sources: [], queries: [] }
}

export function parseJson(text) {
  try { return JSON.parse(text) } catch { /* try fenced or embedded JSON */ }
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/)
  if (fenced) { try { return JSON.parse(fenced[1]) } catch { /* fall through */ } }
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start >= 0 && end > start) { try { return JSON.parse(text.slice(start, end + 1)) } catch { /* fall through */ } }
  return null
}
