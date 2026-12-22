import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeLearning } from './lib/learningStore.js'
import { analyzePerformance, recommendations, reportPayload, rollup } from './lib/performance.js'

const topics = [{ key: 'u~os2~0', title: 'Process Scheduling', source: 'university', groupLabel: 'OS · Unit 2' }, { key: 'u~os2~1', title: 'Threads', source: 'university', groupLabel: 'OS · Unit 2' }]
let counter = 0
function q(topicKey, concept, score, difficulty = 'medium', hash = `q${counter += 1}`) { return { topicKey, concept, score, difficulty, hash, prompt: `Question ${hash}`, type: 'mcq' } }
function attempt(questions, at) { return { id: `a${counter += 1}`, scope: { type: 'topic', keys: [], label: 'Test' }, submittedAt: at, questions, score: questions.reduce((sum, { score }) => sum + score, 0), total: questions.length } }

test('opening or studying a topic is not evidence of understanding', () => {
  const learning = normalizeLearning({ topicState: { 'u~os2~0': { openedAt: '2026-12-01T00:00:00Z', studiedAt: '2026-12-01T00:00:00Z' } } })
  const analysis = analyzePerformance(learning, topics)
  assert.equal(analysis.topics['u~os2~0'].status, 'untested')
  assert.equal(analysis.overview.averageAccuracy, null)
  assert.equal(recommendations(analysis, learning, topics)[0].type, 'assess')
})

test('one easy correct answer is insufficient, not strong', () => {
  const learning = normalizeLearning({ attempts: [attempt([q('u~os2~0', 'FCFS', 1, 'easy')], '2026-12-01T00:00:00Z')] })
  assert.equal(analyzePerformance(learning, topics).topics['u~os2~0'].status, 'insufficient')
})

test('strong needs enough questions, attempts and harder questions', () => {
  const first = attempt(Array.from({ length: 5 }, () => q('u~os2~0', 'FCFS', 1, 'medium')), '2026-12-01T00:00:00Z')
  const oneTest = analyzePerformance(normalizeLearning({ attempts: [first] }), topics).topics['u~os2~0']
  assert.equal(oneTest.status, 'promising')
  const second = attempt(Array.from({ length: 4 }, () => q('u~os2~0', 'SJF', 1, 'hard')), '2026-12-02T00:00:00Z')
  assert.equal(analyzePerformance(normalizeLearning({ attempts: [first, second] }), topics).topics['u~os2~0'].status, 'strong')
})

test('repeated identical questions cannot inflate accuracy', () => {
  const wrong = Array.from({ length: 5 }, () => q('u~os2~0', 'Round Robin', 0))
  const repeat = q('u~os2~0', 'FCFS', 1, 'medium', 'same')
  const attempts = [attempt(wrong, '2026-12-01T00:00:00Z'), ...Array.from({ length: 10 }, (_, index) => attempt([{ ...repeat }], `2026-12-0${2 + (index % 7)}T0${index % 10}:00:00Z`))]
  const stats = analyzePerformance(normalizeLearning({ attempts }), topics).topics['u~os2~0']
  assert.equal(stats.unique, 6)
  assert.ok(stats.accuracy < 0.6, `accuracy ${stats.accuracy} should stay low`)
})

test('concept-level weaknesses and recommendations come from real mistakes', () => {
  const questions = [...Array.from({ length: 4 }, () => q('u~os2~0', 'FCFS', 1)), ...Array.from({ length: 4 }, () => q('u~os2~0', 'Round Robin', 0))]
  const learning = normalizeLearning({ attempts: [attempt(questions, '2026-12-01T00:00:00Z')] })
  const analysis = analyzePerformance(learning, topics)
  const stats = analysis.topics['u~os2~0']
  assert.equal(stats.concepts.find(({ concept }) => concept === 'Round Robin').status, 'weak')
  assert.equal(stats.concepts.find(({ concept }) => concept === 'FCFS').status, 'strong')
  assert.deepEqual(analysis.weakConcepts.map(({ concept }) => concept), ['Round Robin'])
  const recs = recommendations(analysis, learning, topics)
  assert.ok(recs.some(({ type, concepts }) => type === 'concepts' && concepts.includes('Round Robin')))
  const payload = reportPayload(analysis, topics)
  assert.equal(payload.topics[0].formalAccuracyPercent, 50)
})

test('games stay a separate signal and only suggest a confirming test', () => {
  const game = (id) => ({ id, gameType: 'clock', topicKey: 'u~os2~1', items: [{ concept: 'Thread', correct: false }, { concept: 'Thread', correct: false }, { concept: 'Thread', correct: true }], finishedAt: '2026-12-01T00:00:00Z' })
  const learning = normalizeLearning({ gameAttempts: [game('g1'), game('g2')] })
  const analysis = analyzePerformance(learning, topics)
  const stats = analysis.topics['u~os2~1']
  assert.equal(stats.status, 'untested')
  assert.equal(stats.game.struggling, true)
  assert.equal(recommendations(analysis, learning, topics)[0].type, 'confirm')
})

test('revision effect compares scores before and after revising', () => {
  const before = attempt(Array.from({ length: 5 }, () => q('u~os2~0', 'RR', 0)), '2026-12-01T00:00:00Z')
  const after = attempt(Array.from({ length: 5 }, () => q('u~os2~0', 'RR', 1)), '2026-12-05T00:00:00Z')
  const learning = normalizeLearning({ attempts: [before, after], revisions: [{ topicKey: 'u~os2~0', kind: 'notes', at: '2026-12-03T00:00:00Z' }] })
  const stats = analyzePerformance(learning, topics).topics['u~os2~0']
  assert.deepEqual(stats.revisionEffect, { before: 0, after: 1, change: 1 })
  assert.equal(rollup(analyzePerformance(learning, topics), ['u~os2~0', 'u~os2~1']).assessedTopics, 1)
})
