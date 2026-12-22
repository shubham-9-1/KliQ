// Student learning records: documents (metadata), syllabus links, assessment
// attempts, game attempts, flashcards, planner, notes and the XP ledger.
// All functions are pure (state in, new state out) so they can be unit tested;
// the App persists the result to localStorage. Large data (page text, generated
// lessons, chat history) lives in IndexedDB via idb.js.

export const LEARNING_STORAGE_KEY = 'kliq-learning-v1'
export const XP_RULES = { easy: 2, medium: 3, hard: 5, gameItem: 1, gameDailyCapPerTopic: 15, gameMinAccuracy: 0.4, flashcard: 1, flashcardDailyCap: 10 }

export const emptyLearning = Object.freeze({
  version: 1,
  documents: [],
  links: [],
  topicState: {},
  attempts: [],
  gameAttempts: [],
  flashcards: {},
  xp: [],
  planner: { examDates: [], tasks: [] },
  notes: [],
  revisions: [],
  settings: { aiConsent: false, level: 'beginner', language: 'english' },
})

const arr = (value) => (Array.isArray(value) ? value : [])
const obj = (value) => (value && typeof value === 'object' && !Array.isArray(value) ? value : {})
const validDate = (value) => typeof value === 'string' && Number.isFinite(Date.parse(value))

export function newId(prefix) {
  const random = globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`
  return `${prefix}-${random.replace(/-/g, '').slice(0, 14)}`
}

export function normalizeLearning(saved) {
  const value = obj(saved)
  if (value.version !== undefined && value.version !== 1) return structuredClone(emptyLearning)
  const planner = obj(value.planner)
  const settings = obj(value.settings)
  return {
    version: 1,
    documents: arr(value.documents).filter((doc) => typeof doc?.id === 'string' && typeof doc.filename === 'string' && Array.isArray(doc.outline?.chapters)),
    links: arr(value.links).filter((link) => typeof link?.docKey === 'string' && typeof link.uniKey === 'string'),
    topicState: obj(value.topicState),
    attempts: arr(value.attempts).filter((attempt) => typeof attempt?.id === 'string' && Array.isArray(attempt.questions) && validDate(attempt.submittedAt)),
    gameAttempts: arr(value.gameAttempts).filter((attempt) => typeof attempt?.id === 'string' && typeof attempt.topicKey === 'string' && Array.isArray(attempt.items) && validDate(attempt.finishedAt)),
    flashcards: obj(value.flashcards),
    xp: arr(value.xp).filter((entry) => Number.isFinite(entry?.amount) && validDate(entry.at)),
    planner: { examDates: arr(planner.examDates).filter((exam) => typeof exam?.id === 'string' && validDate(exam.date)), tasks: arr(planner.tasks).filter((task) => typeof task?.id === 'string' && typeof task.title === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(task.date)) },
    notes: arr(value.notes).filter((note) => typeof note?.id === 'string' && typeof note.text === 'string'),
    revisions: arr(value.revisions).filter((item) => typeof item?.topicKey === 'string' && validDate(item.at)),
    settings: { aiConsent: settings.aiConsent === true, level: ['beginner', 'intermediate', 'advanced'].includes(settings.level) ? settings.level : 'beginner', language: settings.language === 'hinglish' ? 'hinglish' : 'english' },
  }
}

export function loadLearning(storage) {
  try { return normalizeLearning(JSON.parse((storage ?? globalThis.localStorage)?.getItem(LEARNING_STORAGE_KEY) ?? 'null')) } catch { return normalizeLearning(null) }
}

export function saveLearning(state, storage) {
  try { (storage ?? globalThis.localStorage)?.setItem(LEARNING_STORAGE_KEY, JSON.stringify(state)); return true } catch { return false }
}

export const dayKey = (date = new Date()) => {
  const value = new Date(date)
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`
}

// ---- Documents and links -------------------------------------------------
export const addDocument = (state, doc) => ({ ...state, documents: [doc, ...state.documents.filter(({ id }) => id !== doc.id)] })
export const updateDocument = (state, id, patch) => ({ ...state, documents: state.documents.map((doc) => (doc.id === id ? { ...doc, ...patch } : doc)) })
export function removeDocument(state, id) {
  const prefix = `d~${id}~`
  const flashcards = Object.fromEntries(Object.entries(state.flashcards).filter(([, card]) => !card.topicKey?.startsWith(prefix)))
  return { ...state, documents: state.documents.filter((doc) => doc.id !== id), links: state.links.filter(({ docKey }) => !docKey.startsWith(prefix)), flashcards, notes: state.notes }
}

export function setLink(state, docKey, uniKey, by = 'student', meta = {}) {
  if (state.links.some((link) => link.docKey === docKey && link.uniKey === uniKey)) return state
  return { ...state, links: [...state.links, { id: newId('link'), docKey, uniKey, by, confidence: meta.confidence || null, reason: meta.reason || '', createdAt: new Date().toISOString() }] }
}
export const removeLink = (state, linkId) => ({ ...state, links: state.links.filter(({ id }) => id !== linkId) })

// ---- Topic study state ---------------------------------------------------
// Opening a topic is recorded, but never counts as understanding.
export function markTopic(state, key, field, at = new Date().toISOString()) {
  if (!['openedAt', 'studiedAt'].includes(field)) return state
  const current = state.topicState[key] || {}
  if (field === 'openedAt' && current.openedAt) return { ...state, topicState: { ...state.topicState, [key]: { ...current, lastOpenedAt: at } } }
  return { ...state, topicState: { ...state.topicState, [key]: { ...current, [field]: at, lastOpenedAt: at } } }
}
export function unmarkStudied(state, key) {
  const current = state.topicState[key]
  if (!current) return state
  const { studiedAt: _removed, ...rest } = current
  return { ...state, topicState: { ...state.topicState, [key]: rest } }
}

export const recordRevision = (state, topicKey, kind, at = new Date().toISOString()) => ({ ...state, revisions: [...state.revisions, { topicKey, kind, at }].slice(-500) })

// ---- XP ledger -------------------------------------------------------------
export const xpTotal = (state) => state.xp.reduce((sum, { amount }) => sum + amount, 0)

function xpForAttempt(state, attempt) {
  const correctBefore = new Set(state.attempts.flatMap(({ questions }) => questions.filter(({ score }) => score === 1).map(({ hash }) => hash)))
  let amount = 0
  for (const question of attempt.questions) {
    if (!question.score || correctBefore.has(question.hash)) continue
    amount += Math.round((XP_RULES[question.difficulty] || XP_RULES.medium) * question.score)
    correctBefore.add(question.hash)
  }
  return amount
}

// ---- Assessments -----------------------------------------------------------
export function recordAttempt(state, attempt) {
  const amount = xpForAttempt(state, attempt)
  const xp = amount > 0 ? [...state.xp, { id: newId('xp'), at: attempt.submittedAt, amount, reason: `Correct answers in ${attempt.scope.label}`, sourceType: 'test' }] : state.xp
  return { ...state, attempts: [...state.attempts, attempt], xp }
}

// ---- Games -----------------------------------------------------------------
export function gameXpFor(state, attempt) {
  const correct = attempt.items.filter(({ correct: isCorrect }) => isCorrect).length
  const accuracy = attempt.items.length ? correct / attempt.items.length : 0
  if (accuracy < XP_RULES.gameMinAccuracy) return 0
  const today = dayKey(attempt.finishedAt)
  const earnedToday = state.xp.filter((entry) => entry.sourceType === 'game' && entry.topicKey === attempt.topicKey && dayKey(entry.at) === today).reduce((sum, { amount }) => sum + amount, 0)
  return Math.max(0, Math.min(correct * XP_RULES.gameItem, XP_RULES.gameDailyCapPerTopic - earnedToday))
}

export function recordGameAttempt(state, attempt) {
  const amount = gameXpFor(state, attempt)
  const xp = amount > 0 ? [...state.xp, { id: newId('xp'), at: attempt.finishedAt, amount, reason: `${attempt.gameLabel} game`, sourceType: 'game', topicKey: attempt.topicKey }] : state.xp
  return { ...state, gameAttempts: [...state.gameAttempts, { ...attempt, xpAwarded: amount }], xp }
}

// ---- Flashcards (SM-2 style spaced repetition) -----------------------------
export function addFlashcards(state, topicKey, cards, now = new Date()) {
  const existingFronts = new Set(Object.values(state.flashcards).filter((card) => card.topicKey === topicKey).map(({ front }) => front.toLowerCase()))
  const flashcards = { ...state.flashcards }
  for (const card of cards) {
    if (existingFronts.has(card.front.toLowerCase())) continue
    existingFronts.add(card.front.toLowerCase())
    const id = newId('card')
    flashcards[id] = { id, topicKey, front: card.front, back: card.back, concept: card.concept || '', ease: 2.5, interval: 0, reps: 0, lapses: 0, due: now.toISOString(), createdAt: now.toISOString(), lastRating: null }
  }
  return { ...state, flashcards }
}

export function scheduleCard(card, rating, now = new Date()) {
  // rating: 'again' (needs revision), 'hard' (difficult), 'good', 'easy'
  const quality = { again: 1, hard: 3, good: 4, easy: 5 }[rating]
  if (!quality) return card
  let { ease, interval, reps, lapses } = card
  if (quality < 3) {
    reps = 0
    lapses += 1
    interval = 0
  } else {
    reps += 1
    interval = reps === 1 ? 1 : reps === 2 ? (quality === 3 ? 2 : 3) : Math.round(interval * ease * (quality === 3 ? 0.8 : quality === 5 ? 1.3 : 1))
  }
  ease = Math.max(1.3, ease + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)))
  const due = new Date(now.getTime() + (interval === 0 ? 10 * 60 * 1000 : interval * 86400000))
  return { ...card, ease: Number(ease.toFixed(2)), interval, reps, lapses, due: due.toISOString(), lastRating: rating, lastReviewedAt: now.toISOString() }
}

export function reviewFlashcard(state, cardId, rating, now = new Date()) {
  const card = state.flashcards[cardId]
  if (!card) return state
  const next = { ...state, flashcards: { ...state.flashcards, [cardId]: scheduleCard(card, rating, now) } }
  if (!['good', 'easy'].includes(rating)) return next
  const today = dayKey(now)
  const earned = state.xp.filter((entry) => entry.sourceType === 'flashcard' && dayKey(entry.at) === today).reduce((sum, { amount }) => sum + amount, 0)
  if (earned >= XP_RULES.flashcardDailyCap) return next
  return { ...next, xp: [...next.xp, { id: newId('xp'), at: now.toISOString(), amount: XP_RULES.flashcard, reason: 'Flashcard recalled', sourceType: 'flashcard', topicKey: card.topicKey }] }
}

export const removeFlashcard = (state, cardId) => { const flashcards = { ...state.flashcards }; delete flashcards[cardId]; return { ...state, flashcards } }
export const dueCards = (state, now = new Date(), topicKey = null) => Object.values(state.flashcards).filter((card) => (!topicKey || card.topicKey === topicKey) && Date.parse(card.due) <= now.getTime())

// ---- Planner ---------------------------------------------------------------
export function addTask(state, task) {
  const duplicate = state.planner.tasks.some((item) => !item.done && item.topicKey && item.topicKey === task.topicKey && item.type === task.type && item.date === task.date)
  if (duplicate) return state
  return { ...state, planner: { ...state.planner, tasks: [...state.planner.tasks, { id: newId('task'), done: false, source: 'student', ...task }] } }
}
export const toggleTask = (state, id, at = new Date().toISOString()) => ({ ...state, planner: { ...state.planner, tasks: state.planner.tasks.map((task) => (task.id === id ? { ...task, done: !task.done, doneAt: task.done ? null : at } : task)) } })
export const removeTask = (state, id) => ({ ...state, planner: { ...state.planner, tasks: state.planner.tasks.filter((task) => task.id !== id) } })
export const addExamDate = (state, exam) => ({ ...state, planner: { ...state.planner, examDates: [...state.planner.examDates, { id: newId('exam'), ...exam }] } })
export const removeExamDate = (state, id) => ({ ...state, planner: { ...state.planner, examDates: state.planner.examDates.filter((exam) => exam.id !== id) } })

// ---- Notes -----------------------------------------------------------------
export const addNote = (state, note) => ({ ...state, notes: [{ id: newId('note'), createdAt: new Date().toISOString(), ...note }, ...state.notes] })
export const removeNote = (state, id) => ({ ...state, notes: state.notes.filter((note) => note.id !== id) })

export const setSettings = (state, patch) => ({ ...state, settings: { ...state.settings, ...patch } })
