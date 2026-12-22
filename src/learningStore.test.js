import test from 'node:test'
import assert from 'node:assert/strict'
import { addFlashcards, addTask, normalizeLearning, recordAttempt, recordGameAttempt, removeDocument, reviewFlashcard, scheduleCard, XP_RULES, xpTotal } from './lib/learningStore.js'

const base = () => normalizeLearning(null)
const attempt = (id, questions, at = '2026-12-01T10:00:00.000Z') => ({ id, scope: { type: 'topic', keys: ['t'], label: 'T' }, submittedAt: at, questions, score: 0, total: questions.length })

test('XP is only earned the first time a question is answered correctly', () => {
  const question = { hash: 'h1', difficulty: 'hard', score: 1, topicKey: 't' }
  let state = recordAttempt(base(), attempt('a1', [question]))
  assert.equal(xpTotal(state), XP_RULES.hard)
  state = recordAttempt(state, attempt('a2', [question]))
  assert.equal(xpTotal(state), XP_RULES.hard)
  state = recordAttempt(state, attempt('a3', [{ ...question, hash: 'h2', score: 0 }]))
  assert.equal(xpTotal(state), XP_RULES.hard)
})

test('games give no XP for guessing and cap XP per topic per day', () => {
  const items = (correct, total) => Array.from({ length: total }, (_, index) => ({ concept: 'c', correct: index < correct }))
  const game = (id, correct, total, at = '2026-12-01T10:00:00.000Z') => ({ id, gameType: 'clock', gameLabel: 'Beat the Clock', topicKey: 't', items: items(correct, total), finishedAt: at })
  let state = recordGameAttempt(base(), game('g1', 3, 10))
  assert.equal(xpTotal(state), 0, 'below minimum accuracy')
  state = recordGameAttempt(state, game('g2', 10, 10))
  state = recordGameAttempt(state, game('g3', 10, 10))
  assert.equal(xpTotal(state), XP_RULES.gameDailyCapPerTopic)
  state = recordGameAttempt(state, game('g4', 10, 10, '2026-12-02T10:00:00.000Z'))
  assert.equal(xpTotal(state), XP_RULES.gameDailyCapPerTopic + 10)
  assert.equal(state.gameAttempts.length, 4)
})

test('spaced repetition grows intervals and resets on failure', () => {
  const now = new Date('2026-12-01T00:00:00Z')
  let card = { ease: 2.5, interval: 0, reps: 0, lapses: 0 }
  card = scheduleCard(card, 'good', now)
  assert.equal(card.interval, 1)
  card = scheduleCard(card, 'good', now)
  assert.equal(card.interval, 3)
  card = scheduleCard(card, 'easy', now)
  assert.ok(card.interval > 3)
  card = scheduleCard(card, 'again', now)
  assert.equal(card.interval, 0)
  assert.equal(card.lapses, 1)
  assert.equal(Date.parse(card.due) - now.getTime(), 10 * 60 * 1000)
})

test('flashcards are de-duplicated and flashcard XP is capped daily', () => {
  let state = addFlashcards(base(), 't', [{ front: 'Q1', back: 'A1' }, { front: 'q1', back: 'dup' }])
  assert.equal(Object.keys(state.flashcards).length, 1)
  const fronts = Array.from({ length: 15 }, (_, index) => ({ front: `Card ${index}`, back: 'x' }))
  state = addFlashcards(state, 't', fronts)
  const now = new Date('2026-12-01T10:00:00Z')
  for (const id of Object.keys(state.flashcards)) state = reviewFlashcard(state, id, 'good', now)
  assert.equal(xpTotal(state), XP_RULES.flashcardDailyCap)
})

test('planner skips duplicate open tasks and documents clean up their data', () => {
  let state = addTask(base(), { date: '2026-12-02', title: 'Revise', topicKey: 'd~doc1~c1t1', type: 'revise' })
  state = addTask(state, { date: '2026-12-02', title: 'Revise again', topicKey: 'd~doc1~c1t1', type: 'revise' })
  assert.equal(state.planner.tasks.length, 1)
  state = { ...state, documents: [{ id: 'doc1', filename: 'a.pdf', outline: { chapters: [] } }], links: [{ docKey: 'd~doc1~c1t1', uniKey: 'u~x~0' }] }
  state = addFlashcards(state, 'd~doc1~c1t1', [{ front: 'F', back: 'B' }])
  state = removeDocument(state, 'doc1')
  assert.equal(state.documents.length, 0)
  assert.equal(state.links.length, 0)
  assert.equal(Object.keys(state.flashcards).length, 0)
})

test('normalization rejects corrupt records and unknown versions', () => {
  const state = normalizeLearning({ attempts: [{ id: 'x' }], documents: [{ id: 'd' }], settings: { aiConsent: 'yes', level: 'expert' } })
  assert.equal(state.attempts.length, 0)
  assert.equal(state.documents.length, 0)
  assert.equal(state.settings.aiConsent, false)
  assert.equal(state.settings.level, 'beginner')
  assert.equal(normalizeLearning({ version: 9, notes: [{ id: 'n', text: 'x' }] }).notes.length, 0)
})
