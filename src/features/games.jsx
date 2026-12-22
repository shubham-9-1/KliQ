import { useEffect, useMemo, useRef, useState } from 'react'

export const GAME_INFO = {
  match: { label: 'Memory Match', blurb: 'Match terms with their meanings, formulas with uses, concepts with examples.' },
  clock: { label: 'Beat the Clock', blurb: 'Fast questions against the timer. Streaks multiply your score.' },
  debug: { label: 'Debug the Concept', blurb: 'Spot the statements, formulas or code that contain a mistake.' },
  order: { label: 'Build the Concept', blurb: 'Put the steps of a process or algorithm in the right order.' },
  case: { label: 'Case Challenge', blurb: 'Apply the topic to real-world scenarios.' },
}

export function seededShuffle(items, seed = Date.now()) {
  const result = [...items]
  let state = seed % 2147483647 || 1
  for (let index = result.length - 1; index > 0; index -= 1) {
    state = (state * 16807) % 2147483647
    const swap = state % (index + 1)
    ;[result[index], result[swap]] = [result[swap], result[index]]
  }
  return result
}

function Finish({ children }) {
  return <div className="g-finish">{children}</div>
}

export function MemoryMatch({ game, onFinish }) {
  const cards = useMemo(() => seededShuffle(game.pairs.flatMap((pair, index) => [{ id: `t${index}`, pair: index, kind: 'term', text: pair.term }, { id: `d${index}`, pair: index, kind: 'definition', text: pair.definition }])), [game])
  const [selected, setSelected] = useState(null)
  const [matched, setMatched] = useState([])
  const [missed, setMissed] = useState({})
  const [flash, setFlash] = useState(null)
  const done = matched.length === game.pairs.length
  useEffect(() => {
    if (done) onFinish({ items: game.pairs.map((pair, index) => ({ concept: pair.concept || pair.term, correct: !missed[index] })), score: game.pairs.length - Object.keys(missed).length, maxScore: game.pairs.length })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done])
  function pick(card) {
    if (matched.includes(card.pair) || done) return
    if (!selected || selected.kind === card.kind) { setSelected(card); return }
    if (selected.pair === card.pair) { setMatched((current) => [...current, card.pair]); setFlash({ ids: [selected.id, card.id], ok: true }) }
    else { const termPair = selected.kind === 'term' ? selected.pair : card.pair; setMissed((current) => ({ ...current, [termPair]: true })); setFlash({ ids: [selected.id, card.id], ok: false }) }
    setSelected(null)
    setTimeout(() => setFlash(null), 600)
  }
  return <div>
    <p className="k-help">Select a term, then its matching description. A pair counts as mastered only if you match it on the first try. Matched {matched.length}/{game.pairs.length}.</p>
    <div className="g-match-grid">{cards.map((card) => <button type="button" key={card.id} className={`g-match-card ${card.kind} ${selected?.id === card.id ? 'selected' : ''} ${matched.includes(card.pair) ? 'matched' : ''} ${flash?.ids.includes(card.id) ? (flash.ok ? 'ok' : 'bad') : ''}`} onClick={() => pick(card)} disabled={matched.includes(card.pair)}><small>{card.kind === 'term' ? 'TERM' : 'MEANING'}</small>{card.text}</button>)}</div>
  </div>
}

export function BeatTheClock({ game, onFinish }) {
  const questions = game.questions
  const [index, setIndex] = useState(0)
  const [timeLeft, setTimeLeft] = useState(questions.length * 12)
  const [streak, setStreak] = useState(0)
  const [score, setScore] = useState(0)
  const [results, setResults] = useState([])
  const [feedback, setFeedback] = useState(null)
  const finished = useRef(false)
  const over = index >= questions.length || timeLeft <= 0
  useEffect(() => { if (over) return undefined; const id = setInterval(() => setTimeLeft((value) => value - 1), 1000); return () => clearInterval(id) }, [over])
  useEffect(() => {
    if (over && !finished.current) { finished.current = true; onFinish({ items: results, score, maxScore: questions.length * 30, extra: `${results.filter(({ correct }) => correct).length}/${questions.length} correct${index < questions.length ? ` · ${questions.length - index} unanswered when time ran out` : ''}` }) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [over])
  if (over) return <Finish><p>Time! Final score <strong>{score}</strong>.</p></Finish>
  const question = questions[index]
  function answer(choice) {
    if (feedback) return
    const correct = choice === question.answer
    const multiplier = correct ? Math.min(3, 1 + Math.floor((streak + 1) / 3)) : 1
    const points = correct ? (question.difficulty === 'hard' ? 15 : question.difficulty === 'medium' ? 10 : 6) * multiplier : 0
    setScore((value) => value + points)
    setStreak((value) => (correct ? value + 1 : 0))
    setResults((current) => [...current, { concept: question.concept, correct }])
    setFeedback({ correct, choice, points, multiplier })
    setTimeout(() => { setFeedback(null); setIndex((value) => value + 1) }, correct ? 700 : 1800)
  }
  return <div className="g-clock">
    <div className="g-hud"><span className={`g-time ${timeLeft <= 10 ? 'urgent' : ''}`}>{timeLeft}s</span><span>Score {score}</span><span>Streak {streak}{streak >= 2 ? ` · ×${Math.min(3, 1 + Math.floor(streak / 3))}` : ''}</span><span>{index + 1}/{questions.length}</span></div>
    <h3>{question.prompt}</h3>
    <div className="k-choices">{question.choices.map((choice, choiceIndex) => <button type="button" key={choiceIndex} className={feedback ? choiceIndex === question.answer ? 'correct' : choiceIndex === feedback.choice ? 'wrong' : '' : ''} onClick={() => answer(choiceIndex)} disabled={Boolean(feedback)}><span>{String.fromCharCode(65 + choiceIndex)}</span>{choice}</button>)}</div>
    {feedback && <p className={`g-feedback ${feedback.correct ? 'ok' : 'bad'}`}>{feedback.correct ? `+${feedback.points}${feedback.multiplier > 1 ? ` (×${feedback.multiplier} streak)` : ''}` : `Not quite. ${question.explanation || ''}`}</p>}
  </div>
}

export function DebugConcept({ game, onFinish }) {
  const [answers, setAnswers] = useState({})
  const [checked, setChecked] = useState(false)
  const items = game.items
  function check() {
    setChecked(true)
    const results = items.map((item, index) => ({ concept: item.concept, correct: answers[index] === (item.isCorrect ? 'ok' : 'bug') }))
    onFinish({ items: results, score: results.filter(({ correct }) => correct).length, maxScore: items.length })
  }
  return <div>
    <p className="k-help">For each statement, decide whether it is correct or contains a mistake.</p>
    <ol className="g-debug-list">{items.map((item, index) => { const right = answers[index] === (item.isCorrect ? 'ok' : 'bug'); return <li key={index} className={checked ? right ? 'ok' : 'bad' : ''}>
      <pre className="g-statement">{item.statement}</pre>
      <div className="k-segmented" role="group" aria-label={`Statement ${index + 1}`}><button type="button" aria-pressed={answers[index] === 'ok'} disabled={checked} onClick={() => setAnswers((current) => ({ ...current, [index]: 'ok' }))}>Correct</button><button type="button" aria-pressed={answers[index] === 'bug'} disabled={checked} onClick={() => setAnswers((current) => ({ ...current, [index]: 'bug' }))}>Has a mistake</button></div>
      {checked && <p className="g-reveal">{item.isCorrect ? 'This statement is correct.' : `Mistake. Fix: ${item.fix}`}</p>}
    </li> })}</ol>
    {!checked && <button type="button" className="primary-button" onClick={check} disabled={Object.keys(answers).length < items.length}>Check answers ({Object.keys(answers).length}/{items.length})</button>}
  </div>
}

export function BuildConcept({ game, onFinish }) {
  const [orders, setOrders] = useState(() => game.sequences.map((sequence, index) => seededShuffle(sequence.steps.map((_, stepIndex) => stepIndex), Date.now() + index * 97)))
  const [checked, setChecked] = useState(false)
  const [dragging, setDragging] = useState(null)
  function move(sequenceIndex, from, to) {
    if (to < 0 || to >= orders[sequenceIndex].length || checked) return
    setOrders((current) => current.map((order, index) => { if (index !== sequenceIndex) return order; const next = [...order]; const [item] = next.splice(from, 1); next.splice(to, 0, item); return next }))
  }
  function check() {
    setChecked(true)
    const items = game.sequences.flatMap((sequence, sequenceIndex) => orders[sequenceIndex].map((stepIndex, position) => ({ concept: sequence.concept, correct: stepIndex === position })))
    onFinish({ items, score: items.filter(({ correct }) => correct).length, maxScore: items.length })
  }
  return <div>
    <p className="k-help">Drag the steps, or use the arrows, to put them in the correct order. Each step in the right position scores a point.</p>
    {game.sequences.map((sequence, sequenceIndex) => <section key={sequenceIndex} className="g-sequence"><h3>{sequence.title}</h3><ol>{orders[sequenceIndex].map((stepIndex, position) => <li key={stepIndex} draggable={!checked} onDragStart={() => setDragging({ sequenceIndex, position })} onDragOver={(event) => event.preventDefault()} onDrop={() => { if (dragging?.sequenceIndex === sequenceIndex) move(sequenceIndex, dragging.position, position); setDragging(null) }} className={checked ? stepIndex === position ? 'ok' : 'bad' : ''}>
      <span className="g-step-num">{position + 1}</span><span className="g-step-text">{sequence.steps[stepIndex]}</span>
      {!checked ? <span className="g-step-move"><button type="button" aria-label="Move up" onClick={() => move(sequenceIndex, position, position - 1)} disabled={position === 0}>↑</button><button type="button" aria-label="Move down" onClick={() => move(sequenceIndex, position, position + 1)} disabled={position === orders[sequenceIndex].length - 1}>↓</button></span> : stepIndex !== position && <small>should be #{stepIndex + 1}</small>}
    </li>)}</ol></section>)}
    {!checked && <button type="button" className="primary-button" onClick={check}>Check order</button>}
  </div>
}

export function CaseChallenge({ game, onFinish }) {
  const [index, setIndex] = useState(0)
  const [choice, setChoice] = useState(null)
  const [results, setResults] = useState([])
  const scenario = game.scenarios[index]
  const revealed = results.length > index
  function submit() {
    const next = [...results, { concept: scenario.concept, correct: choice === scenario.answer }]
    setResults(next)
    if (next.length === game.scenarios.length) onFinish({ items: next, score: next.filter(({ correct }) => correct).length, maxScore: next.length })
  }
  if (!scenario) return null
  return <div className="g-case">
    <p className="k-help">Scenario {index + 1} of {game.scenarios.length}</p>
    <blockquote>{scenario.scenario}</blockquote>
    <h3>{scenario.question}</h3>
    <div className="k-choices">{scenario.choices.map((item, choiceIndex) => <button type="button" key={choiceIndex} disabled={revealed} className={revealed ? choiceIndex === scenario.answer ? 'correct' : choiceIndex === choice ? 'wrong' : '' : choice === choiceIndex ? 'selected' : ''} onClick={() => setChoice(choiceIndex)}><span>{String.fromCharCode(65 + choiceIndex)}</span>{item}</button>)}</div>
    {!revealed ? <button type="button" className="primary-button" disabled={choice === null} onClick={submit}>Submit decision</button> : <><p className={`g-feedback ${results[index].correct ? 'ok' : 'bad'}`}>{results[index].correct ? 'Good decision.' : 'Not the best choice.'} {scenario.explanation}</p>{index < game.scenarios.length - 1 && <button type="button" className="primary-button" onClick={() => { setIndex((value) => value + 1); setChoice(null) }}>Next scenario</button>}</>}
  </div>
}

export const GAME_COMPONENTS = { match: MemoryMatch, clock: BeatTheClock, debug: DebugConcept, order: BuildConcept, case: CaseChallenge }
