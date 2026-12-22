// Validation for AI-generated learning content. Shared by the Node server (which
// rejects malformed model output before it reaches the browser) and the client
// (which re-checks anything restored from local storage). Nothing here invents
// content: invalid items are dropped and callers report when too little remains.

export const DIFFICULTIES = ['easy', 'medium', 'hard']
export const QUESTION_TYPES = ['mcq', 'short']
export const GAME_TYPES = ['match', 'clock', 'debug', 'order', 'case']

const text = (value, max = 2000) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '')
const multiline = (value, max = 4000) => (typeof value === 'string' ? value.trim().slice(0, max) : '')
const intOrNull = (value) => (Number.isInteger(value) && value > 0 ? value : null)

export function normalizeText(value) {
  return String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
}

// Stable, dependency-free hash (FNV-1a) used to recognise repeated questions.
export function hashText(value) {
  let hash = 0x811c9dc5
  const input = normalizeText(value)
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash.toString(36)
}

function validChoices(choices) {
  if (!Array.isArray(choices) || choices.length < 3 || choices.length > 5) return null
  const cleaned = choices.map((choice) => text(choice, 400))
  if (cleaned.some((choice) => !choice)) return null
  if (new Set(cleaned.map(normalizeText)).size !== cleaned.length) return null
  return cleaned
}

export function validateQuestion(raw, allowedTopicKeys = null) {
  if (!raw || typeof raw !== 'object') return null
  const type = QUESTION_TYPES.includes(raw.type) ? raw.type : Array.isArray(raw.choices) ? 'mcq' : 'short'
  const prompt = multiline(raw.prompt, 1500)
  const concept = text(raw.concept, 120)
  const difficulty = DIFFICULTIES.includes(raw.difficulty) ? raw.difficulty : 'medium'
  const explanation = multiline(raw.explanation, 2000)
  const topicKey = text(raw.topicKey, 200)
  if (!prompt || prompt.length < 8 || !concept || !explanation) return null
  if (allowedTopicKeys && !allowedTopicKeys.includes(topicKey)) return null
  const base = { type, prompt, concept, difficulty, explanation, topicKey, sourcePage: intOrNull(raw.sourcePage), hash: hashText(prompt) }
  if (type === 'mcq') {
    const choices = validChoices(raw.choices)
    if (!choices || !Number.isInteger(raw.answer) || raw.answer < 0 || raw.answer >= choices.length) return null
    return { ...base, choices, answer: raw.answer }
  }
  const modelAnswer = multiline(raw.modelAnswer, 2500)
  if (!modelAnswer) return null
  return { ...base, modelAnswer }
}

// Keeps valid, de-duplicated questions and reports how many each topic received.
export function validateQuestionSet(raw, plan, allowedTypes = QUESTION_TYPES) {
  const allowed = plan.map(({ key }) => key)
  const items = Array.isArray(raw?.questions) ? raw.questions : []
  const seen = new Set()
  const questions = []
  const perTopic = Object.fromEntries(allowed.map((key) => [key, 0]))
  const quota = Object.fromEntries(plan.map(({ key, count }) => [key, count]))
  for (const item of items) {
    const question = validateQuestion(item, allowed)
    if (!question || seen.has(question.hash) || !allowedTypes.includes(question.type)) continue
    if (perTopic[question.topicKey] >= quota[question.topicKey]) continue
    seen.add(question.hash)
    perTopic[question.topicKey] += 1
    questions.push(question)
  }
  return { questions, perTopic }
}

export function validateGrade(raw) {
  const score = [0, 0.5, 1].includes(raw?.score) ? raw.score : null
  const feedback = multiline(raw?.feedback, 1500)
  if (score === null || !feedback) return null
  return { score, feedback, misconception: text(raw?.misconception, 300) }
}

export function validateFlashcards(raw) {
  const cards = (Array.isArray(raw?.cards) ? raw.cards : []).map((card) => ({ front: multiline(card?.front, 600), back: multiline(card?.back, 1200), concept: text(card?.concept, 120) })).filter(({ front, back }) => front && back)
  const seen = new Set()
  return cards.filter(({ front }) => { const key = normalizeText(front); if (seen.has(key)) return false; seen.add(key); return true }).slice(0, 30)
}

export function validatePodcast(raw) {
  const turns = (Array.isArray(raw?.turns) ? raw.turns : []).map((turn) => ({ speaker: turn?.speaker === 'B' ? 'B' : 'A', text: multiline(turn?.text, 1200) })).filter(({ text: line }) => line)
  return turns.length >= 4 ? turns.slice(0, 60) : null
}

export function validateOutline(raw, pageCount) {
  const inRange = (start, end) => Number.isInteger(start) && Number.isInteger(end) && start >= 1 && end >= start && end <= pageCount
  const chapters = []
  for (const chapter of Array.isArray(raw?.chapters) ? raw.chapters : []) {
    const title = text(chapter?.title, 160)
    if (!title || !inRange(chapter.pageStart, chapter.pageEnd)) continue
    const topics = (Array.isArray(chapter.topics) ? chapter.topics : []).map((topic) => ({
      title: text(topic?.title, 160),
      pageStart: topic?.pageStart,
      pageEnd: topic?.pageEnd,
      prerequisites: (Array.isArray(topic?.prerequisites) ? topic.prerequisites : []).map((item) => text(item, 160)).filter(Boolean).slice(0, 5),
    })).filter((topic) => topic.title && inRange(topic.pageStart, topic.pageEnd) && topic.pageStart >= chapter.pageStart && topic.pageEnd <= chapter.pageEnd)
    chapters.push({ title, pageStart: chapter.pageStart, pageEnd: chapter.pageEnd, topics: topics.length ? topics.slice(0, 40) : [{ title, pageStart: chapter.pageStart, pageEnd: chapter.pageEnd, prerequisites: [] }] })
  }
  return chapters.slice(0, 60)
}

export function validateLinks(raw, docKeys, uniKeys) {
  const links = (Array.isArray(raw?.links) ? raw.links : []).filter((link) => docKeys.includes(link?.docKey) && uniKeys.includes(link?.uniKey)).map((link) => ({ docKey: link.docKey, uniKey: link.uniKey, confidence: ['high', 'medium', 'low'].includes(link.confidence) ? link.confidence : 'low', reason: text(link.reason, 300) }))
  const linkedDocKeys = new Set(links.map(({ docKey }) => docKey))
  const beyond = (Array.isArray(raw?.beyondSyllabus) ? raw.beyondSyllabus : []).filter((key) => docKeys.includes(key) && !linkedDocKeys.has(key))
  return { links, beyondSyllabus: [...new Set(beyond)] }
}

export function validateGame(type, raw) {
  if (type === 'match') {
    const pairs = (Array.isArray(raw?.pairs) ? raw.pairs : []).map((pair) => ({ term: text(pair?.term, 80), definition: text(pair?.definition, 220), concept: text(pair?.concept, 120) })).filter(({ term, definition }) => term && definition)
    const unique = pairs.filter((pair, index) => pairs.findIndex(({ term, definition }) => normalizeText(term) === normalizeText(pair.term) || normalizeText(definition) === normalizeText(pair.definition)) === index)
    return unique.length >= 4 ? { pairs: unique.slice(0, 8) } : null
  }
  if (type === 'clock') {
    const questions = (Array.isArray(raw?.questions) ? raw.questions : []).map((item) => {
      const choices = validChoices(item?.choices)
      const prompt = text(item?.prompt, 400)
      if (!choices || !prompt || !Number.isInteger(item.answer) || item.answer < 0 || item.answer >= choices.length) return null
      return { prompt, choices, answer: item.answer, concept: text(item.concept, 120) || 'General', difficulty: DIFFICULTIES.includes(item.difficulty) ? item.difficulty : 'medium', explanation: text(item.explanation, 400) }
    }).filter(Boolean)
    return questions.length >= 5 ? { questions: questions.slice(0, 15) } : null
  }
  if (type === 'debug') {
    const items = (Array.isArray(raw?.items) ? raw.items : []).map((item) => ({ statement: multiline(item?.statement, 800), isCorrect: item?.isCorrect === true, fix: text(item?.fix, 500), concept: text(item?.concept, 120) || 'General' })).filter(({ statement, isCorrect, fix }) => statement && (isCorrect || fix))
    const wrong = items.filter(({ isCorrect }) => !isCorrect).length
    return items.length >= 5 && wrong >= 2 && wrong < items.length ? { items: items.slice(0, 10) } : null
  }
  if (type === 'order') {
    const sequences = (Array.isArray(raw?.sequences) ? raw.sequences : []).map((sequence) => ({ title: text(sequence?.title, 160), concept: text(sequence?.concept, 120) || 'Process', steps: (Array.isArray(sequence?.steps) ? sequence.steps : []).map((step) => text(step, 200)).filter(Boolean) })).filter(({ title, steps }) => title && steps.length >= 3 && steps.length <= 8 && new Set(steps.map(normalizeText)).size === steps.length)
    return sequences.length ? { sequences: sequences.slice(0, 3) } : null
  }
  if (type === 'case') {
    const scenarios = (Array.isArray(raw?.scenarios) ? raw.scenarios : []).map((item) => {
      const choices = validChoices(item?.choices)
      const scenario = multiline(item?.scenario, 1500)
      const question = text(item?.question, 400)
      if (!choices || !scenario || !question || !Number.isInteger(item.answer) || item.answer < 0 || item.answer >= choices.length) return null
      return { scenario, question, choices, answer: item.answer, explanation: multiline(item.explanation, 1200), concept: text(item.concept, 120) || 'Application' }
    }).filter(Boolean)
    return scenarios.length >= 2 ? { scenarios: scenarios.slice(0, 4) } : null
  }
  return null
}
