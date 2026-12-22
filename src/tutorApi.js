async function postTutorRequest(body) {
  let response
  try {
    response = await fetch('/api/tutor', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(65_000),
    })
  } catch (error) {
    if (error.name === 'TimeoutError') throw new Error('Tutor took too long to respond. Please try again.')
    throw new Error('Tutor service is unavailable. Start the KliQ app with npm run dev and try again.')
  }
  const result = await response.json().catch(() => null)
  if (!response.ok) {
    const message = result?.error || (response.status === 502
      ? 'Gemini could not process this request. Your PDF topics are still available; check the AI server configuration and try again.'
      : `Tutor request failed (${response.status}).`)
    throw new Error(message)
  }
  return result
}

export function analyzePdfTopics(document) {
  return postTutorRequest({ action: 'analyze', filename: document.filename, pages: document.pages })
}

export function askTutor({ topic, context, mode, language, question }) {
  return postTutorRequest({ action: 'explain', topic, context, mode, language, question })
}
