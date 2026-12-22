// Hand-authored levels are tied to stable topic IDs in the sample course.
export const gameLevels = [
  { id: 'cell-courier-oxygen', topicId: 'cell-membrane', title: 'Oxygen diffusion', subtitle: 'Follow the concentration gradient', molecule: 'O₂', mechanism: 'simple diffusion', gate: { x: 2, y: 2, label: 'LIPID' }, gateStep: 1, maxMoves: 4, route: ['right', 'right', 'right'], hint: 'Oxygen is small and non-polar. It can pass through the phospholipid bilayer without a transport protein.', explanation: 'Oxygen moves down its concentration gradient through the lipid bilayer by simple diffusion.' },
  { id: 'cell-courier-water', topicId: 'cell-membrane', title: 'Water through aquaporin', subtitle: 'Find the water channel', molecule: 'H₂O', mechanism: 'facilitated osmosis', gate: { x: 2, y: 3, label: 'AQUA' }, gateStep: 2, maxMoves: 5, route: ['down', 'right', 'right', 'up'], hint: 'Water crosses the membrane by osmosis. Aquaporins provide a selective channel.', explanation: 'Aquaporins allow water to cross the membrane quickly by facilitated osmosis.' },
  { id: 'cell-courier-ion', topicId: 'cell-membrane', title: 'Ion transport', subtitle: 'Use a selective protein channel', molecule: 'Na⁺', mechanism: 'channel-mediated transport', gate: { x: 2, y: 1, label: 'ION' }, gateStep: 2, maxMoves: 5, route: ['up', 'right', 'right', 'down'], hint: 'Charged ions do not pass through the hydrophobic core. Use a membrane channel.', explanation: 'The charged sodium ion crosses through a selective membrane protein channel by channel-mediated transport, down its electrochemical gradient.' },
]

export const validQuiz = (topic) => Array.isArray(topic?.questions) && topic.questions.length >= 3 && topic.questions.every((question) => Number.isInteger(question.answer) && question.answer >= 0 && question.answer < question.choices?.length)
export const levelForTopic = (topicId, levels = gameLevels) => levels.find((level) => level.topicId === topicId) ?? null
export function quizUnlockEligible(topic, result) {
  return Boolean(levelForTopic(topic?.id) && validQuiz(topic) && result && Number.isInteger(result.score) && Number.isInteger(result.total) && result.total >= 3 && result.total === topic.questions.length && result.score >= 0 && result.score <= result.total && result.score * 3 >= result.total * 2)
}

export function advancePuzzle(level, state, direction) {
  if (!['up', 'down', 'left', 'right'].includes(direction) || state.status !== 'playing') return { ...state, message: state.message }
  const moves = state.moves + 1
  if (direction === level.route[state.step]) {
    const step = state.step + 1
    return step === level.route.length
      ? { ...state, step, moves, status: 'won', feedback: 'success', message: `Route complete. ${level.explanation}` }
      : { ...state, step, moves, feedback: 'correct', message: step === level.gateStep ? `You reached the ${level.gate.label.toLowerCase()} transport gate. Continue to the destination.` : 'Good route. Keep moving toward the destination.' }
  }
  if (moves >= level.maxMoves) return { ...state, moves, status: 'failed', feedback: 'incorrect', message: `Move limit reached. ${level.hint}` }
  return { ...state, moves, feedback: 'incorrect', message: `That route does not match ${level.mechanism}. ${level.hint}` }
}

export const newPuzzleState = () => ({ step: 0, moves: 0, status: 'playing', feedback: 'neutral', message: 'Use the directional controls to guide the molecule.' })

export function restorePuzzleState(level, savedRun) {
  if (!level || !savedRun || savedRun.levelId !== level.id || !Number.isInteger(savedRun.step) || savedRun.step < 0 || savedRun.step >= level.route.length || !Number.isInteger(savedRun.moves) || savedRun.moves < savedRun.step || savedRun.moves > level.maxMoves) return newPuzzleState()
  const failed = savedRun.moves === level.maxMoves
  return { step: savedRun.step, moves: savedRun.moves, status: failed ? 'failed' : 'playing', feedback: 'neutral', message: failed ? `Move limit reached. ${level.hint}` : savedRun.step ? 'Route restored. Continue from your current position.' : 'Use the directional controls to guide the molecule.' }
}
