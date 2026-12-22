import test from 'node:test'
import assert from 'node:assert/strict'
import { gameLevels, advancePuzzle, newPuzzleState, quizUnlockEligible, restorePuzzleState } from './gameLevels.js'
import { completeGameLevel, emptyGameProgress, GAME_STORAGE_KEY, getGameXp, loadGameProgress, normalizeGameProgress, saveGameProgress, saveGameRun, startGameLevel, syncQuizUnlocks, unlockFromQuiz } from './gameProgress.js'
import { topics } from './course.js'

function memoryStorage(value = null) {
  let data = value
  return { getItem: () => data, setItem: (_key, next) => { data = next }, clear: () => { data = null } }
}

test('valid published sample quiz unlocks its topic levels at exactly two-thirds', () => {
  const state = unlockFromQuiz(emptyGameProgress, topics[0], { score: 2, total: 3 })
  assert.deepEqual(state.unlockedLevelIds, gameLevels.map(({ id }) => id))
  assert.equal(quizUnlockEligible(topics[0], { score: 1, total: 3 }), false)
  assert.equal(quizUnlockEligible(topics[0], { score: 2, total: 2 }), false)
})

test('missing, too-small, malformed, or mismatched quizzes cannot unlock a game', () => {
  const topic = { ...topics[0], questions: topics[0].questions.slice(0, 2) }
  assert.equal(quizUnlockEligible(topic, { score: 2, total: 2 }), false)
  assert.equal(quizUnlockEligible({ id: 'teacher-topic-a', questions: [] }, { score: 3, total: 3 }), false)
  assert.deepEqual(unlockFromQuiz(emptyGameProgress, topic, { score: 2, total: 2 }), emptyGameProgress)
  assert.deepEqual(unlockFromQuiz(emptyGameProgress, topics[0], { score: 9, total: 3 }), emptyGameProgress)
})

test('earned unlocks persist after a later lower score and reload', () => {
  const unlocked = unlockFromQuiz(emptyGameProgress, topics[0], { score: 3, total: 3 })
  assert.deepEqual(syncQuizUnlocks(unlocked, topics, { 'cell-membrane-quiz': { score: 0, total: 3 } }).unlockedLevelIds, unlocked.unlockedLevelIds)
})

test('level clear pays ten XP once and retry preserves best result', () => {
  const unlocked = unlockFromQuiz(emptyGameProgress, topics[0], { score: 2, total: 3 })
  const cleared = completeGameLevel(unlocked, gameLevels[0].id, 4, '2026-10-29T10:00:00.000Z')
  const replayed = completeGameLevel(cleared, gameLevels[0].id, 6, '2026-10-29T10:01:00.000Z')
  const improved = completeGameLevel(replayed, gameLevels[0].id, 2, '2026-10-29T10:02:00.000Z')
  assert.equal(getGameXp(cleared), 10)
  assert.equal(getGameXp(replayed), 10)
  assert.equal(getGameXp(improved), 10)
  assert.equal(improved.completedLevels[gameLevels[0].id].bestMoves, 2)
})

test('malformed storage is safe and valid game progress persists and resets', () => {
  assert.deepEqual(loadGameProgress(memoryStorage('{bad')), emptyGameProgress)
  assert.deepEqual(normalizeGameProgress({ unlockedLevelIds: ['bogus'], completedLevels: { nope: { bestMoves: 0 } }, xp: 999 }), emptyGameProgress)
  assert.deepEqual(normalizeGameProgress({ version: 77, unlockedLevelIds: gameLevels.map(({ id }) => id) }), emptyGameProgress)
  const storage = memoryStorage()
  const progress = unlockFromQuiz(emptyGameProgress, topics[0], { score: 2, total: 3 })
  assert.equal(saveGameProgress(progress, storage), true)
  assert.deepEqual(loadGameProgress(storage), progress)
  storage.clear()
  assert.deepEqual(loadGameProgress(storage), emptyGameProgress)
  assert.equal(GAME_STORAGE_KEY, 'kliq-game-progress-v1')
})

test('an active route resumes from its validated step and move count', () => {
  const level = gameLevels[1]
  const unlocked = unlockFromQuiz(emptyGameProgress, topics[0], { score: 2, total: 3 })
  const started = startGameLevel(unlocked, level.id)
  let run = newPuzzleState()
  run = advancePuzzle(level, run, 'down')
  run = advancePuzzle(level, run, 'left')
  const saved = saveGameRun(started, level.id, run)
  const storage = memoryStorage()
  saveGameProgress(saved, storage)
  const restored = loadGameProgress(storage)
  assert.deepEqual(restored.activeRun, { levelId: level.id, step: 1, moves: 2 })
  assert.equal(restorePuzzleState(level, restored.activeRun).step, 1)
  assert.equal(restorePuzzleState(level, restored.activeRun).moves, 2)
  assert.deepEqual(saveGameRun(started, level.id, { ...run, moves: 999 }), started)
})

test('puzzle enforces the route, move limit, and successful clear', () => {
  const level = gameLevels[0]
  let state = newPuzzleState()
  state = advancePuzzle(level, state, 'left')
  assert.match(state.message, /simple diffusion/)
  state = advancePuzzle(level, state, 'right')
  state = advancePuzzle(level, state, 'right')
  state = advancePuzzle(level, state, 'right')
  assert.equal(state.status, 'won')
  assert.equal(advancePuzzle(level, state, 'left').moves, state.moves)

  let failed = newPuzzleState()
  for (let i = 0; i < level.maxMoves; i += 1) failed = advancePuzzle(level, failed, 'left')
  assert.equal(failed.status, 'failed')
  assert.equal(advancePuzzle(level, failed, 'right').moves, level.maxMoves)
})

test('each authored path crosses its illustrated membrane gate and teaches its matching mechanism', () => {
  for (const level of gameLevels) {
    let position = { x: 1, y: 2 }
    let state = newPuzzleState()
    for (const direction of level.route) {
      state = advancePuzzle(level, state, direction)
      position = { x: position.x + (direction === 'right' ? 1 : direction === 'left' ? -1 : 0), y: position.y + (direction === 'down' ? 1 : direction === 'up' ? -1 : 0) }
      if (state.step === level.gateStep) assert.deepEqual(position, { x: level.gate.x, y: level.gate.y })
    }
    assert.equal(state.status, 'won', level.id)
    assert.match(state.message, new RegExp(level.mechanism))
  }
})
