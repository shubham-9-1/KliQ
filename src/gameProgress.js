import { gameLevels, quizUnlockEligible } from './gameLevels.js'

export const GAME_STORAGE_KEY = 'kliq-game-progress-v1'
export const emptyGameProgress = { version: 1, unlockedLevelIds: [], completedLevels: {}, rewardedLevelIds: [], activeLevelId: null, activeRun: null }
const levelIds = gameLevels.map(({ id }) => id)

export function normalizeGameProgress(saved) {
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return emptyGameProgress
  if (saved.version !== undefined && saved.version !== 1) return emptyGameProgress
  const unlockedLevelIds = [...new Set((Array.isArray(saved.unlockedLevelIds) ? saved.unlockedLevelIds : []).filter((id) => levelIds.includes(id)))]
  const rewardedLevelIds = [...new Set((Array.isArray(saved.rewardedLevelIds) ? saved.rewardedLevelIds : []).filter((id) => levelIds.includes(id)))]
  const rawCompleted = saved.completedLevels && typeof saved.completedLevels === 'object' && !Array.isArray(saved.completedLevels) ? saved.completedLevels : {}
  const completedLevels = {}
  for (const [id, result] of Object.entries(rawCompleted)) {
    if (levelIds.includes(id) && result && Number.isInteger(result.bestMoves) && result.bestMoves > 0 && Number.isFinite(Date.parse(result.completedAt))) {
      completedLevels[id] = { bestMoves: result.bestMoves, completedAt: result.completedAt }
      if (!unlockedLevelIds.includes(id)) unlockedLevelIds.push(id)
    }
  }
  const activeLevelId = levelIds.includes(saved.activeLevelId) && unlockedLevelIds.includes(saved.activeLevelId) && !completedLevels[saved.activeLevelId] ? saved.activeLevelId : null
  const level = gameLevels.find(({ id }) => id === activeLevelId)
  const rawRun = saved.activeRun
  const activeRun = level && rawRun?.levelId === activeLevelId && Number.isInteger(rawRun.step) && rawRun.step >= 0 && rawRun.step < level.route.length && Number.isInteger(rawRun.moves) && rawRun.moves >= rawRun.step && rawRun.moves <= level.maxMoves ? { levelId: activeLevelId, step: rawRun.step, moves: rawRun.moves } : level ? { levelId: activeLevelId, step: 0, moves: 0 } : null
  return { version: 1, unlockedLevelIds, completedLevels, rewardedLevelIds, activeLevelId, activeRun }
}

export function startGameLevel(progress, levelId) {
  const current = normalizeGameProgress(progress)
  if (!current.unlockedLevelIds.includes(levelId)) return current
  if (current.completedLevels[levelId]) return { ...current, activeLevelId: null, activeRun: null }
  return { ...current, activeLevelId: levelId, activeRun: current.activeRun?.levelId === levelId ? current.activeRun : { levelId, step: 0, moves: 0 } }
}

export function saveGameRun(progress, levelId, state) {
  const current = normalizeGameProgress(progress)
  const level = gameLevels.find(({ id }) => id === levelId)
  if (!level || current.activeLevelId !== levelId || !Number.isInteger(state?.step) || state.step < 0 || state.step >= level.route.length || !Number.isInteger(state?.moves) || state.moves < state.step || state.moves > level.maxMoves || !['playing', 'failed'].includes(state.status) || (state.status === 'playing' && state.moves >= level.maxMoves) || (state.status === 'failed' && state.moves !== level.maxMoves)) return current
  return { ...current, activeRun: { levelId, step: state.step, moves: state.moves } }
}

export function unlockFromQuiz(progress, topic, result) {
  if (!quizUnlockEligible(topic, result)) return normalizeGameProgress(progress)
  const current = normalizeGameProgress(progress)
  const levelIds = gameLevels.filter((item) => item.topicId === topic.id).map(({ id }) => id)
  const unlockedLevelIds = [...new Set([...current.unlockedLevelIds, ...levelIds])]
  return unlockedLevelIds.length === current.unlockedLevelIds.length ? current : { ...current, unlockedLevelIds }
}

export function completeGameLevel(progress, levelId, bestMoves, completedAt = new Date().toISOString()) {
  if (!levelIds.includes(levelId) || !Number.isInteger(bestMoves) || bestMoves < 1 || !Number.isFinite(Date.parse(completedAt))) return normalizeGameProgress(progress)
  const current = normalizeGameProgress(progress)
  if (!current.unlockedLevelIds.includes(levelId)) return current
  const previous = current.completedLevels[levelId]
  const improved = !previous || bestMoves < previous.bestMoves
  const completedLevels = { ...current.completedLevels, [levelId]: { bestMoves: improved ? bestMoves : previous.bestMoves, completedAt: improved ? completedAt : previous.completedAt } }
  const rewardedLevelIds = current.rewardedLevelIds.includes(levelId) ? current.rewardedLevelIds : [...current.rewardedLevelIds, levelId]
  return { ...current, completedLevels, rewardedLevelIds, activeLevelId: current.activeLevelId === levelId ? null : current.activeLevelId, activeRun: current.activeLevelId === levelId ? null : current.activeRun }
}

export function syncQuizUnlocks(progress, topics, quizResults) {
  let next = normalizeGameProgress(progress)
  for (const topic of topics) next = unlockFromQuiz(next, topic, quizResults?.[`${topic.id}-quiz`])
  return next
}

export const getGameXp = (progress) => normalizeGameProgress(progress).rewardedLevelIds.length * 10
export function loadGameProgress(storage) {
  try { return normalizeGameProgress(JSON.parse((storage ?? globalThis.localStorage)?.getItem(GAME_STORAGE_KEY) ?? 'null')) } catch { return emptyGameProgress }
}
export function saveGameProgress(progress, storage) {
  try { (storage ?? globalThis.localStorage)?.setItem(GAME_STORAGE_KEY, JSON.stringify(normalizeGameProgress(progress))); return true } catch { return false }
}
