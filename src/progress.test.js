import test from 'node:test'
import assert from 'node:assert/strict'
import { completeLesson, completeQuiz, emptyProgress, getXp, loadProgress, saveProgress, STORAGE_KEY } from './progress.js'
import { course, lessonStatus, nextIncompleteLesson, topics } from './course.js'
import { getRecommendations, getTutorResponse } from './learning.js'

function memoryStorage(initial = null) {
  let value = initial
  return { getItem: () => value, setItem: (_key, next) => { value = next }, clear: () => { value = null } }
}

test('first lesson completion awards 20 XP and duplicate completion does not award more', () => {
  const once = completeLesson(emptyProgress, 'cell-membrane')
  const twice = completeLesson(once, 'cell-membrane')
  assert.deepEqual(once.completedLessons, ['cell-membrane'])
  assert.equal(getXp(once), 20)
  assert.equal(getXp(twice), 20)
})

test('quiz completion stores latest score, while retry cannot earn duplicate XP', () => {
  const first = completeQuiz(emptyProgress, 'cell-membrane-quiz', 2, 3, '2026-10-28T10:00:00.000Z')
  const retry = completeQuiz(first, 'cell-membrane-quiz', 3, 3, '2026-10-28T10:05:00.000Z')
  assert.equal(first.quizResults['cell-membrane-quiz'].score, 2)
  assert.equal(retry.quizResults['cell-membrane-quiz'].score, 3)
  assert.equal(getXp(retry), 30)
})

test('saves and reloads valid activity, and reset returns an empty state', () => {
  const storage = memoryStorage()
  const progress = completeQuiz(completeLesson(emptyProgress, 'organelles'), 'organelles-quiz', 1, 3)
  assert.equal(saveProgress(progress, storage), true)
  assert.deepEqual(loadProgress(storage), progress)
  storage.clear()
  assert.deepEqual(loadProgress(storage), emptyProgress)
  assert.equal(getXp(loadProgress(storage)), 0)
})

test('malformed and outdated saved values are safely normalized', () => {
  assert.deepEqual(loadProgress(memoryStorage('{broken')), emptyProgress)
  const storage = memoryStorage(JSON.stringify({ completedLessons: ['cell-membrane', 'fake', 'cell-membrane'], completedQuizzes: ['unknown'], quizResults: { bad: { score: 8 } }, xp: 999999 }))
  const progress = loadProgress(storage)
  assert.deepEqual(progress.completedLessons, ['cell-membrane'])
  assert.deepEqual(progress.completedQuizzes, [])
  assert.equal(getXp(progress), 20)
  assert.equal(progress.quizResults.bad, undefined)
})

test('quiz reward requires a valid stable quiz ID and score', () => {
  assert.equal(completeQuiz(emptyProgress, 'unknown-quiz', 3, 3), emptyProgress)
  assert.equal(completeQuiz(emptyProgress, 'cell-membrane-quiz', 5, 3), emptyProgress)
  assert.equal(STORAGE_KEY, 'kliq-demo-progress-v1')
})

test('course hierarchy provides stable topic IDs and the first incomplete lesson', () => {
  assert.equal(course.subjects[0].units[0].topics.length, topics.length)
  assert.deepEqual(topics.map(({ id }) => id), ['cell-membrane', 'organelles'])
  assert.equal(nextIncompleteLesson(topics, []).id, 'cell-membrane')
  assert.equal(nextIncompleteLesson(topics, ['cell-membrane']).id, 'organelles')
  assert.equal(nextIncompleteLesson(topics, ['cell-membrane', 'organelles']), null)
})

test('course lesson status reflects saved completion without counting visits', () => {
  assert.equal(lessonStatus(topics, [], 'cell-membrane'), 'current')
  assert.equal(lessonStatus(topics, [], 'organelles'), 'upcoming')
  assert.equal(lessonStatus(topics, ['cell-membrane'], 'cell-membrane'), 'completed')
  assert.equal(lessonStatus(topics, ['cell-membrane'], 'organelles'), 'current')
})

test('recommendations use saved quiz scores and do not invent weak topics', () => {
  const empty = getRecommendations(topics, {}, [])
  assert.deepEqual(empty.revision, [])
  assert.equal(empty.nextLesson.id, 'cell-membrane')
  const results = {
    'cell-membrane-quiz': { score: 1, total: 3 },
    'organelles-quiz': { score: 2, total: 3 },
    'unknown-quiz': { score: 0, total: 3 },
  }
  const recommendations = getRecommendations(topics, results, ['cell-membrane'])
  assert.deepEqual(recommendations.revision.map(({ topic, type }) => [topic.id, type]), [['cell-membrane', 'review'], ['organelles', 'practice']])
  assert.equal(recommendations.nextLesson.id, 'organelles')
})

test('local Tutor selects topic answers and offers an honest out-of-scope fallback', () => {
  assert.match(getTutorResponse('cell-membrane', 'What are phospholipids?'), /water-loving heads/)
  assert.match(getTutorResponse('organelles', 'What do ribosomes make?'), /build proteins/)
  assert.match(getTutorResponse('organelles', 'Can you predict my exam grade?'), /local KliQ Tutor demo/)
})
