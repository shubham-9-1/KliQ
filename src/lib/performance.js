// Performance intelligence. Everything here is computed from the student's real
// assessment and game records; nothing is assumed. Formal tests decide mastery;
// game results are kept as a separate, supporting signal.

export const RULES = {
  minUniqueForJudgement: 5,
  strongAccuracy: 0.8,
  strongMinUnique: 8,
  strongMinAttempts: 2,
  strongMinHarder: 3,
  weakAccuracy: 0.5,
  improvingDelta: 0.15,
  repeatWeight: 0.3,
  conceptMinAnswers: 3,
  gameStruggleAccuracy: 0.5,
}
const DIFFICULTY_WEIGHT = { easy: 1, medium: 1.5, hard: 2 }
export const STATUS_LABELS = {
  insufficient: 'Not enough data',
  strong: 'Strong',
  promising: 'Doing well · needs more evidence',
  improving: 'Improving',
  developing: 'Developing',
  'needs-attention': 'Needs attention',
  untested: 'Not tested yet',
}

const round = (value) => Math.round(value * 100) / 100
const byTime = (left, right) => left.at.localeCompare(right.at)

function emptyTopicStats(key) {
  return { key, attemptIds: new Set(), answered: 0, unique: 0, weight: 0, earned: 0, rawCorrect: 0, byDifficulty: { easy: { n: 0, correct: 0 }, medium: { n: 0, correct: 0 }, hard: { n: 0, correct: 0 } }, perAttempt: new Map(), concepts: new Map(), lastAttemptAt: null, mistakes: [] }
}

export function collectEvidence(learning) {
  const evidence = []
  for (const attempt of [...learning.attempts].sort((a, b) => a.submittedAt.localeCompare(b.submittedAt))) {
    for (const question of attempt.questions) {
      if (!question.topicKey || !Number.isFinite(question.score)) continue
      evidence.push({ attemptId: attempt.id, at: attempt.submittedAt, topicKey: question.topicKey, concept: question.concept || 'General', difficulty: question.difficulty || 'medium', score: question.score, hash: question.hash, prompt: question.prompt, misconception: question.misconception || '', type: question.type })
    }
  }
  return evidence.sort(byTime)
}

function classify(stats) {
  if (stats.unique === 0) return { status: 'untested', reason: 'No formal test questions answered yet.' }
  if (stats.unique < RULES.minUniqueForJudgement) return { status: 'insufficient', reason: `Only ${stats.unique} different question${stats.unique === 1 ? '' : 's'} answered; KliQ needs at least ${RULES.minUniqueForJudgement} before judging.` }
  const harder = stats.byDifficulty.medium.n + stats.byDifficulty.hard.n
  const harderAccuracy = harder ? (stats.byDifficulty.medium.correct + stats.byDifficulty.hard.correct) / harder : 0
  const trend = stats.trend
  const delta = trend.length >= 2 ? trend.at(-1).accuracy - trend[0].accuracy : 0
  if (stats.accuracy < RULES.weakAccuracy) return { status: 'needs-attention', reason: `${Math.round(stats.accuracy * 100)}% weighted accuracy across ${stats.unique} questions.` }
  if (stats.accuracy >= RULES.strongAccuracy) {
    if (stats.unique >= RULES.strongMinUnique && stats.attempts >= RULES.strongMinAttempts && harder >= RULES.strongMinHarder && harderAccuracy >= 0.7) return { status: 'strong', reason: `${Math.round(stats.accuracy * 100)}% across ${stats.unique} questions in ${stats.attempts} tests, including ${harder} medium/hard questions.` }
    return { status: 'promising', reason: `High accuracy, but strong status needs ${RULES.strongMinUnique}+ questions over ${RULES.strongMinAttempts}+ tests with medium/hard questions.` }
  }
  if (trend.length >= 2 && delta >= RULES.improvingDelta) return { status: 'improving', reason: `Accuracy rose from ${Math.round(trend[0].accuracy * 100)}% to ${Math.round(trend.at(-1).accuracy * 100)}%.` }
  return { status: 'developing', reason: `${Math.round(stats.accuracy * 100)}% weighted accuracy; keep practising.` }
}

function gameSignals(learning) {
  const topics = new Map()
  for (const attempt of learning.gameAttempts) {
    const current = topics.get(attempt.topicKey) || { attempts: 0, items: 0, correct: 0, concepts: new Map(), byType: {}, lastAt: null }
    current.attempts += 1
    current.lastAt = !current.lastAt || attempt.finishedAt > current.lastAt ? attempt.finishedAt : current.lastAt
    current.byType[attempt.gameType] = (current.byType[attempt.gameType] || 0) + 1
    for (const item of attempt.items) {
      current.items += 1
      if (item.correct) current.correct += 1
      const concept = current.concepts.get(item.concept || 'General') || { concept: item.concept || 'General', n: 0, missed: 0 }
      concept.n += 1
      if (!item.correct) concept.missed += 1
      current.concepts.set(concept.concept, concept)
    }
    topics.set(attempt.topicKey, current)
  }
  const result = {}
  for (const [key, value] of topics) {
    const accuracy = value.items ? value.correct / value.items : 0
    const strugglingConcepts = [...value.concepts.values()].filter(({ missed }) => missed >= 3).map(({ concept, missed, n }) => ({ concept, missed, n }))
    result[key] = { attempts: value.attempts, items: value.items, correct: value.correct, accuracy: round(accuracy), byType: value.byType, lastAt: value.lastAt, struggling: (value.attempts >= 2 && accuracy < RULES.gameStruggleAccuracy) || strugglingConcepts.length > 0, strugglingConcepts }
  }
  return result
}

export function analyzePerformance(learning, topics, now = new Date()) {
  const evidence = collectEvidence(learning)
  const stats = new Map()
  const seen = new Map()
  for (const item of evidence) {
    const current = stats.get(item.topicKey) || emptyTopicStats(item.topicKey)
    const seenKey = `${item.topicKey}|${item.hash}`
    const repeat = seen.has(seenKey)
    seen.set(seenKey, true)
    const weight = (DIFFICULTY_WEIGHT[item.difficulty] || 1) * (repeat ? RULES.repeatWeight : 1)
    current.attemptIds.add(item.attemptId)
    current.answered += 1
    if (!repeat) current.unique += 1
    current.weight += weight
    current.earned += weight * item.score
    current.rawCorrect += item.score
    current.byDifficulty[item.difficulty] = current.byDifficulty[item.difficulty] || { n: 0, correct: 0 }
    current.byDifficulty[item.difficulty].n += 1
    current.byDifficulty[item.difficulty].correct += item.score
    const attemptEntry = current.perAttempt.get(item.attemptId) || { at: item.at, n: 0, correct: 0 }
    attemptEntry.n += 1
    attemptEntry.correct += item.score
    current.perAttempt.set(item.attemptId, attemptEntry)
    const concept = current.concepts.get(item.concept) || { concept: item.concept, n: 0, correct: 0, weight: 0, earned: 0, lastAt: null }
    concept.n += 1
    concept.correct += item.score
    concept.weight += weight
    concept.earned += weight * item.score
    concept.lastAt = item.at
    current.concepts.set(item.concept, concept)
    current.lastAttemptAt = item.at
    if (item.score < 1) current.mistakes.push({ concept: item.concept, prompt: item.prompt.slice(0, 160), misconception: item.misconception, at: item.at })
    stats.set(item.topicKey, current)
  }

  const games = gameSignals(learning)
  const topicMap = new Map(topics.map((topic) => [topic.key, topic]))
  const revisionsByTopic = new Map()
  for (const revision of learning.revisions) revisionsByTopic.set(revision.topicKey, [...(revisionsByTopic.get(revision.topicKey) || []), revision])

  const topicStats = {}
  const keys = new Set([...stats.keys(), ...Object.keys(games), ...Object.keys(learning.topicState).filter((key) => learning.topicState[key]?.studiedAt)])
  for (const key of keys) {
    const raw = stats.get(key) || emptyTopicStats(key)
    const trend = [...raw.perAttempt.values()].sort(byTime).map(({ at, n, correct }) => ({ at, accuracy: round(correct / n), n }))
    const accuracy = raw.weight ? raw.earned / raw.weight : 0
    const base = { key, title: topicMap.get(key)?.title || 'Archived topic', source: topicMap.get(key)?.source || (key.startsWith('d~') ? 'document' : 'university'), attempts: raw.attemptIds.size, answered: raw.answered, unique: raw.unique, correct: round(raw.rawCorrect), incorrect: round(raw.answered - raw.rawCorrect), accuracy: round(accuracy), byDifficulty: raw.byDifficulty, trend, lastAttemptAt: raw.lastAttemptAt }
    const { status, reason } = classify(base)
    const concepts = [...raw.concepts.values()].map((concept) => {
      const conceptAccuracy = concept.weight ? concept.earned / concept.weight : 0
      const conceptStatus = concept.n < RULES.conceptMinAnswers ? 'insufficient' : conceptAccuracy >= RULES.strongAccuracy ? 'strong' : conceptAccuracy < RULES.weakAccuracy ? 'weak' : 'developing'
      return { concept: concept.concept, answered: concept.n, correct: round(concept.correct), accuracy: round(conceptAccuracy), status: conceptStatus, lastAt: concept.lastAt }
    }).sort((left, right) => left.accuracy - right.accuracy)
    const harderHandled = ['hard', 'medium', 'easy'].find((level) => raw.byDifficulty[level]?.n >= 2 && raw.byDifficulty[level].correct / raw.byDifficulty[level].n >= 0.6) || null
    const revisions = revisionsByTopic.get(key) || []
    let revisionEffect = null
    if (revisions.length && trend.length >= 2) {
      const firstRevision = revisions[0].at
      const before = trend.filter(({ at }) => at < firstRevision)
      const after = trend.filter(({ at }) => at > revisions.at(-1).at)
      if (before.length && after.length) revisionEffect = { before: before.at(-1).accuracy, after: after.at(-1).accuracy, change: round(after.at(-1).accuracy - before.at(-1).accuracy) }
    }
    topicStats[key] = { ...base, status, statusReason: reason, concepts, difficultyHandled: harderHandled, game: games[key] || null, studiedAt: learning.topicState[key]?.studiedAt || null, revisions: revisions.length, revisionEffect, mistakes: raw.mistakes.slice(-8) }
  }

  const allEvidenceWeight = [...stats.values()].reduce((sum, item) => sum + item.weight, 0)
  const allEarned = [...stats.values()].reduce((sum, item) => sum + item.earned, 0)
  const recentAttempts = [...learning.attempts].sort((a, b) => a.submittedAt.localeCompare(b.submittedAt)).slice(-8).map((attempt) => ({ id: attempt.id, label: attempt.scope.label, at: attempt.submittedAt, accuracy: attempt.total ? round(attempt.score / attempt.total) : 0 }))
  const activeDays = new Set([...learning.attempts.map(({ submittedAt }) => submittedAt), ...learning.gameAttempts.map(({ finishedAt }) => finishedAt), ...Object.values(learning.topicState).map(({ studiedAt }) => studiedAt).filter(Boolean), ...Object.values(learning.flashcards).map(({ lastReviewedAt }) => lastReviewedAt).filter(Boolean)].filter((at) => now - Date.parse(at) <= 14 * 86400000).map((at) => at.slice(0, 10)))
  const values = Object.values(topicStats)
  const weakConcepts = values.flatMap((topic) => topic.concepts.filter(({ status }) => status === 'weak').map((concept) => ({ ...concept, topicKey: topic.key, topicTitle: topic.title })))

  return {
    topics: topicStats,
    overview: {
      topicsOpened: Object.values(learning.topicState).filter(({ openedAt }) => openedAt).length,
      topicsStudied: Object.values(learning.topicState).filter(({ studiedAt }) => studiedAt).length,
      topicsAssessed: values.filter(({ unique }) => unique > 0).length,
      topicsStrong: values.filter(({ status }) => status === 'strong').length,
      topicsNeedRevision: values.filter(({ status, game }) => status === 'needs-attention' || game?.struggling).length,
      testsAttempted: learning.attempts.length,
      gamesPlayed: learning.gameAttempts.length,
      averageAccuracy: allEvidenceWeight ? round(allEarned / allEvidenceWeight) : null,
      activeDaysLast14: activeDays.size,
      recentAttempts,
    },
    weakConcepts,
  }
}

export function rollup(analysis, topicKeys) {
  const items = topicKeys.map((key) => analysis.topics[key]).filter((item) => item?.unique > 0)
  const unique = items.reduce((sum, item) => sum + item.unique, 0)
  if (!unique) return { status: 'untested', accuracy: null, unique: 0, assessedTopics: 0, totalTopics: topicKeys.length }
  const accuracy = items.reduce((sum, item) => sum + item.accuracy * item.unique, 0) / unique
  const status = unique < 10 ? 'insufficient' : accuracy >= RULES.strongAccuracy ? 'strong' : accuracy < RULES.weakAccuracy ? 'needs-attention' : 'developing'
  return { status, accuracy: round(accuracy), unique, assessedTopics: items.length, totalTopics: topicKeys.length }
}

export function recommendations(analysis, learning, topics, now = new Date()) {
  const items = []
  const topicMap = new Map(topics.map((topic) => [topic.key, topic]))
  for (const stats of Object.values(analysis.topics)) {
    if (!topicMap.has(stats.key)) continue
    const weak = stats.concepts.filter(({ status }) => status === 'weak').map(({ concept }) => concept)
    if (stats.status === 'needs-attention') {
      items.push({ id: `revise-${stats.key}`, priority: 1, type: 'revise', topicKey: stats.key, title: `Revise ${stats.title}`, evidence: stats.statusReason, concepts: weak, actions: ['simpler', 'examples', 'practice', 'schedule', 'retest'] })
    } else if (weak.length) {
      items.push({ id: `concepts-${stats.key}`, priority: 2, type: 'concepts', topicKey: stats.key, title: `Strengthen specific concepts in ${stats.title}`, evidence: weak.map((concept) => { const detail = stats.concepts.find((item) => item.concept === concept); return `${concept}: ${detail.correct}/${detail.answered} correct` }).join(' · '), concepts: weak, actions: ['examples', 'practice', 'schedule'] })
    } else if (stats.game?.struggling && stats.unique < RULES.minUniqueForJudgement) {
      items.push({ id: `confirm-${stats.key}`, priority: 2, type: 'confirm', topicKey: stats.key, title: `Check your understanding of ${stats.title}`, evidence: `Game accuracy ${Math.round(stats.game.accuracy * 100)}% over ${stats.game.attempts} games. A short test will confirm whether this is a real gap.`, concepts: stats.game.strugglingConcepts.map(({ concept }) => concept), actions: ['examples', 'practice'] })
    } else if (stats.studiedAt && stats.unique === 0) {
      items.push({ id: `assess-${stats.key}`, priority: 3, type: 'assess', topicKey: stats.key, title: `Test yourself on ${stats.title}`, evidence: 'You marked this topic as studied but have not taken a test on it yet.', concepts: [], actions: ['practice'] })
    } else if (stats.status === 'strong') {
      items.push({ id: `advance-${stats.key}`, priority: 4, type: 'advance', topicKey: stats.key, title: `Challenge yourself on ${stats.title}`, evidence: stats.statusReason, concepts: [], actions: ['hard-practice'] })
    }
  }
  const due = Object.values(learning.flashcards).filter((card) => Date.parse(card.due) <= now.getTime())
  if (due.length) items.push({ id: 'flashcards-due', priority: 2, type: 'flashcards', topicKey: null, title: `${due.length} flashcard${due.length === 1 ? '' : 's'} due for review`, evidence: 'Spaced repetition schedules each card just before you are likely to forget it.', concepts: [], actions: ['review'] })
  return items.sort((left, right) => left.priority - right.priority).slice(0, 12)
}

// Compact, factual data for the AI improvement report.
export function reportPayload(analysis, topics) {
  const topicMap = new Map(topics.map((topic) => [topic.key, topic]))
  const assessed = Object.values(analysis.topics).filter(({ unique, game }) => unique > 0 || game)
  return {
    overview: { testsAttempted: analysis.overview.testsAttempted, averageAccuracyPercent: analysis.overview.averageAccuracy === null ? null : Math.round(analysis.overview.averageAccuracy * 100), gamesPlayed: analysis.overview.gamesPlayed, activeDaysLast14: analysis.overview.activeDaysLast14 },
    topics: assessed.slice(0, 25).map((item) => ({
      topic: item.title,
      subjectOrDocument: topicMap.get(item.key)?.groupLabel || '',
      status: STATUS_LABELS[item.status],
      evidence: item.statusReason,
      formalAccuracyPercent: item.unique ? Math.round(item.accuracy * 100) : null,
      uniqueQuestions: item.unique,
      tests: item.attempts,
      accuracyTrendPercent: item.trend.map(({ accuracy }) => Math.round(accuracy * 100)),
      concepts: item.concepts.map(({ concept, answered, correct, status }) => ({ concept, answered, correct, status })),
      recentMistakes: item.mistakes.slice(-4).map(({ concept, prompt, misconception }) => ({ concept, question: prompt, misconception })),
      revisionEffect: item.revisionEffect,
      gameSignal: item.game ? { games: item.game.attempts, accuracyPercent: Math.round(item.game.accuracy * 100), strugglingConcepts: item.game.strugglingConcepts.map(({ concept }) => concept) } : null,
    })),
  }
}
