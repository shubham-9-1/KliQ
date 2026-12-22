import { topics } from './course.js'
import { getGameXp } from './gameProgress.js'

export const STORAGE_KEY = 'kliq-demo-progress-v1'
export const emptyProgress = { completedLessons: [], completedQuizzes: [], quizResults: {} }

const LESSON_IDS = topics.map(({ id }) => id)
const isLessonId = (id, activeIds = LESSON_IDS) => activeIds.includes(id) || (typeof id === 'string' && /^teacher-topic-[\w-]+$/.test(id))

export function normalizeProgress(saved, activeTopics = topics) {
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return emptyProgress
  const activeIds = activeTopics.map(({ id }) => id)
  const completedLessons = [...new Set((Array.isArray(saved.completedLessons) ? saved.completedLessons : []).filter((id) => isLessonId(id, activeIds)))]
  const rawResults = saved.quizResults && typeof saved.quizResults === 'object' && !Array.isArray(saved.quizResults) ? saved.quizResults : {}
  const quizResults = {}
  const resultIds = Object.keys(rawResults).filter((id) => id.endsWith('-quiz') && isLessonId(id.slice(0, -5), activeIds))
  for (const id of resultIds) {
    const result = rawResults[id]
    if (result && Number.isInteger(result.score) && result.score >= 0 && result.total >= 1 && result.total <= 100 && result.score <= result.total && typeof result.completedAt === 'string' && Number.isFinite(Date.parse(result.completedAt))) {
      quizResults[id] = { score: result.score, total: result.total, completedAt: result.completedAt }
    }
  }
  // Existing saved quiz results count as completed attempts during migration.
  const completedQuizzes = [...new Set((Array.isArray(saved.completedQuizzes) ? saved.completedQuizzes : []).filter((id) => resultIds.includes(id) && quizResults[id]))]
  for (const id of Object.keys(quizResults)) if (!completedQuizzes.includes(id)) completedQuizzes.push(id)
  return { completedLessons, completedQuizzes, quizResults }
}

export function getXp(progress, gameProgress) {
  return progress.completedLessons.length * 20 + progress.completedQuizzes.length * 30 + getGameXp(gameProgress)
}

export function completeLesson(progress, lessonId, activeTopics = topics) {
  if (!isLessonId(lessonId, activeTopics.map(({ id }) => id)) || progress.completedLessons.includes(lessonId)) return progress
  return normalizeProgress({ ...progress, completedLessons: [...progress.completedLessons, lessonId] }, activeTopics)
}

export function completeQuiz(progress, quizId, score, total, completedAt = new Date().toISOString(), activeTopics = topics) {
  const lessonId = quizId?.endsWith('-quiz') ? quizId.slice(0, -5) : ''
  if (!isLessonId(lessonId, activeTopics.map(({ id }) => id)) || !Number.isInteger(score) || score < 0 || !Number.isInteger(total) || score > total || total < 1 || total > 100 || !Number.isFinite(Date.parse(completedAt))) return progress
  const completedQuizzes = progress.completedQuizzes.includes(quizId) ? progress.completedQuizzes : [...progress.completedQuizzes, quizId]
  return normalizeProgress({ ...progress, completedQuizzes, quizResults: { ...progress.quizResults, [quizId]: { score, total, completedAt } } }, activeTopics)
}

export function loadProgress(storage, activeTopics = topics) {
  try { const target = storage ?? globalThis.localStorage; return normalizeProgress(JSON.parse(target?.getItem(STORAGE_KEY) ?? 'null'), activeTopics) } catch { return emptyProgress }
}

export function saveProgress(progress, storage, activeTopics = topics) {
  try { const target = storage ?? globalThis.localStorage; target?.setItem(STORAGE_KEY, JSON.stringify(normalizeProgress(progress, activeTopics))); return true } catch { return false }
}
