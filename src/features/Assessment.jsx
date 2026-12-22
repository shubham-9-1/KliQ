import { useEffect, useMemo, useRef, useState } from 'react'
import { callAi } from '../lib/aiClient.js'
import { addTask, dayKey, newId, recordAttempt } from '../lib/learningStore.js'
import { buildTopicContext, findTopic } from '../lib/topicRegistry.js'
import { AiGate, ErrorNote, Icon, Loading, StatusPill, useLearning } from './shared.jsx'
import Markdown from '../lib/Markdown.jsx'

export function distribute(keys, count, priority = []) {
  const ordered = [...priority.filter((key) => keys.includes(key)), ...keys.filter((key) => !priority.includes(key))]
  const chosen = ordered.slice(0, Math.min(ordered.length, count))
  const base = Math.floor(count / chosen.length)
  let extra = count - base * chosen.length
  return chosen.map((key) => { const share = base + (extra > 0 ? 1 : 0); extra -= 1; return { key, count: share } })
}

function TestSetup({ scope, onStart, compact }) {
  const { analysis, topics } = useLearning()
  const single = scope.keys.length === 1
  const [difficulty, setDifficulty] = useState('medium')
  const [count, setCount] = useState(single ? 5 : Math.min(20, Math.max(10, scope.keys.length * 2)))
  const [types, setTypes] = useState(['mcq'])
  const [timer, setTimer] = useState(0)
  const weak = scope.keys.flatMap((key) => (analysis.topics[key]?.concepts || []).filter(({ status }) => status === 'weak').map(({ concept }) => ({ key, concept })))
  const [focusWeak, setFocusWeak] = useState(false)
  const covered = Math.min(scope.keys.length, count)
  return <form className={`k-test-setup ${compact ? 'compact' : ''}`} onSubmit={(event) => { event.preventDefault(); onStart({ difficulty, count, types, timer, focusWeak }) }}>
    {!compact && <div className="k-test-scope"><strong>{scope.label}</strong><span>{scope.keys.length} topic{scope.keys.length === 1 ? '' : 's'} · {scope.type} test</span></div>}
    <div className="k-field-grid">
      <label>Difficulty<select value={difficulty} onChange={(event) => setDifficulty(event.target.value)}><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option><option value="mixed">Mixed</option></select></label>
      <label>Questions<select value={count} onChange={(event) => setCount(Number(event.target.value))}>{(single ? [3, 5, 8, 10, 15] : [5, 10, 15, 20, 30, 40]).map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
      <label>Timer<select value={timer} onChange={(event) => setTimer(Number(event.target.value))}><option value={0}>Untimed</option>{[5, 10, 15, 20, 30, 45, 60, 90].map((value) => <option key={value} value={value}>{value} min</option>)}</select></label>
      <fieldset><legend>Question types</legend>{[['mcq', 'Multiple choice'], ['short', 'Short answer (AI graded)']].map(([id, label]) => <label key={id} className="k-check"><input type="checkbox" checked={types.includes(id)} onChange={(event) => setTypes((current) => (event.target.checked ? [...current, id] : current.filter((item) => item !== id)))} />{label}</label>)}</fieldset>
    </div>
    {weak.length > 0 && <label className="k-check"><input type="checkbox" checked={focusWeak} onChange={(event) => setFocusWeak(event.target.checked)} />Focus on my weak concepts ({[...new Set(weak.map(({ concept }) => concept))].slice(0, 4).join(', ')})</label>}
    {!single && covered < scope.keys.length && <p className="k-help">{count} questions cover {covered} of {scope.keys.length} topics. KliQ picks untested and weaker topics first. Choose more questions to cover every topic.</p>}
    {!single && covered === scope.keys.length && <p className="k-help">Questions are spread evenly across all {scope.keys.length} topics.</p>}
    {scope.keys.some((key) => !findTopic(topics, key)) && <p className="k-help">Some topics in this scope no longer exist and will be skipped.</p>}
    <button className="primary-button" type="submit" disabled={!types.length}>Generate test <Icon name="arrow" size={15} /></button>
  </form>
}

function Timer({ endsAt, onExpire }) {
  const [now, setNow] = useState(Date.now())
  const fired = useRef(false)
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id) }, [])
  const left = Math.max(0, Math.round((endsAt - now) / 1000))
  useEffect(() => { if (left === 0 && !fired.current) { fired.current = true; onExpire() } }, [left, onExpire])
  return <span className={`k-timer ${left < 60 ? 'urgent' : ''}`} role="timer" aria-live="off">{String(Math.floor(left / 60)).padStart(2, '0')}:{String(left % 60).padStart(2, '0')}</span>
}

function TestRunner({ test, onSubmit }) {
  const [index, setIndex] = useState(0)
  const [responses, setResponses] = useState({})
  const question = test.questions[index]
  const answered = test.questions.filter((item, itemIndex) => responses[itemIndex] !== undefined && responses[itemIndex] !== '').length
  const submit = () => onSubmit(responses)
  return <div className="k-runner">
    <div className="k-runner-top"><span>Question {index + 1} of {test.questions.length} · {answered} answered</span>{test.timer > 0 && <Timer endsAt={test.endsAt} onExpire={submit} />}</div>
    <div className="k-progress-dots" aria-hidden="true">{test.questions.map((item, itemIndex) => <i key={itemIndex} className={`${itemIndex === index ? 'current' : ''} ${responses[itemIndex] !== undefined && responses[itemIndex] !== '' ? 'done' : ''}`} />)}</div>
    <article className="k-question">
      <p className="k-question-meta">{question.concept} · {question.difficulty}{question.type === 'short' ? ' · short answer' : ''}</p>
      <h3><Markdown text={question.prompt} /></h3>
      {question.type === 'mcq' ? <div className="k-choices" role="radiogroup">{question.choices.map((choice, choiceIndex) => <button type="button" role="radio" aria-checked={responses[index] === choiceIndex} key={choiceIndex} className={responses[index] === choiceIndex ? 'selected' : ''} onClick={() => setResponses((current) => ({ ...current, [index]: choiceIndex }))}><span>{String.fromCharCode(65 + choiceIndex)}</span>{choice}</button>)}</div>
        : <><label className="sr-only" htmlFor={`answer-${index}`}>Your answer</label><textarea id={`answer-${index}`} rows={5} value={responses[index] || ''} onChange={(event) => setResponses((current) => ({ ...current, [index]: event.target.value }))} placeholder="Write your answer in your own words…" maxLength={3000} /></>}
    </article>
    <div className="k-runner-nav"><button type="button" className="secondary-button" onClick={() => setIndex((value) => value - 1)} disabled={index === 0}>Previous</button>{index < test.questions.length - 1 ? <button type="button" className="primary-button" onClick={() => setIndex((value) => value + 1)}>Next</button> : <button type="button" className="primary-button" onClick={() => { if (answered < test.questions.length && !window.confirm(`${test.questions.length - answered} question(s) are unanswered and will be marked wrong. Submit anyway?`)) return; submit() }}>Submit test</button>}</div>
  </div>
}

function TestResult({ attempt, onRetake, onDone }) {
  const { navigate, update, topics } = useLearning()
  const [scheduled, setScheduled] = useState(false)
  const graded = attempt.questions.filter(({ score }) => Number.isFinite(score))
  const byTopic = useMemo(() => {
    const map = new Map()
    for (const question of graded) {
      const current = map.get(question.topicKey) || { n: 0, correct: 0 }
      current.n += 1; current.correct += question.score
      map.set(question.topicKey, current)
    }
    return [...map.entries()].map(([key, value]) => ({ key, ...value, topic: findTopic(topics, key) }))
  }, [graded, topics])
  const byConcept = useMemo(() => {
    const map = new Map()
    for (const question of graded) {
      const key = `${question.topicKey}|${question.concept}`
      const current = map.get(key) || { concept: question.concept, topicKey: question.topicKey, n: 0, correct: 0 }
      current.n += 1; current.correct += question.score
      map.set(key, current)
    }
    return [...map.values()].sort((a, b) => a.correct / a.n - b.correct / b.n)
  }, [graded])
  const weakTopics = byTopic.filter(({ n, correct }) => correct / n < 0.6)
  function scheduleRevision() {
    update((state) => weakTopics.reduce((next, { key, topic }) => addTask(addTask(next, { date: dayKey(Date.now() + 86400000), title: `Revise: ${topic?.title || 'topic'}`, topicKey: key, type: 'revise', source: 'recommendation', reason: `Scored below 60% in ${attempt.scope.label}.` }), { date: dayKey(Date.now() + 3 * 86400000), title: `Retest: ${topic?.title || 'topic'}`, topicKey: key, type: 'retest', source: 'recommendation', reason: 'Check whether revision improved your score.' }), state))
    setScheduled(true)
  }
  const accuracy = attempt.total ? attempt.score / attempt.total : 0
  return <div className="k-result">
    <div className="k-result-head"><div><p className="eyebrow">TEST COMPLETE</p><h3>{attempt.scope.label}</h3><p className="k-help">{attempt.difficulty} · {attempt.questions.length} questions · {Math.round(attempt.durationSec / 60)} min{attempt.ungraded ? ` · ${attempt.ungraded} short answer(s) could not be graded and are excluded` : ''}</p></div><div className="k-score"><strong>{Math.round(accuracy * 100)}%</strong><span>{attempt.score}/{attempt.total} correct</span></div></div>
    <div className="k-result-grid">
      <section><h4>By topic</h4><ul className="k-mini-table">{byTopic.map(({ key, n, correct, topic }) => <li key={key}><span>{topic?.title || 'Removed topic'}</span><strong>{correct}/{n}</strong></li>)}</ul></section>
      <section><h4>By concept</h4><ul className="k-mini-table">{byConcept.map(({ concept, topicKey, n, correct }) => <li key={`${topicKey}${concept}`}><span>{concept}</span><strong className={correct / n < 0.5 ? 'bad' : correct / n >= 0.8 ? 'good' : ''}>{correct}/{n}</strong></li>)}</ul><p className="k-help">One test is not enough to judge a concept. My Performance combines all your attempts.</p></section>
    </div>
    <div className="k-row-actions">{weakTopics.length > 0 && <button type="button" className="primary-button" onClick={scheduleRevision} disabled={scheduled}>{scheduled ? 'Revision and retest scheduled' : `Schedule revision for ${weakTopics.length} weak topic${weakTopics.length === 1 ? '' : 's'}`}</button>}<button type="button" className="secondary-button" onClick={onRetake}>New test, new questions</button><button type="button" className="secondary-button" onClick={() => navigate('performance')}>Open My Performance</button>{onDone && <button type="button" className="k-ghost-button" onClick={onDone}>Done</button>}</div>
    <h4>Review every answer</h4>
    <ol className="k-review">{attempt.questions.map((question, index) => {
      const state = !Number.isFinite(question.score) ? 'ungraded' : question.score === 1 ? 'correct' : question.score === 0.5 ? 'partial' : 'wrong'
      return <li key={index} className={`k-review-item ${state}`}>
        <p className="k-question-meta">{question.concept} · {question.difficulty} · {state === 'ungraded' ? 'not graded' : state}{question.sourcePage ? ` · source p. ${question.sourcePage}` : ''}</p>
        <Markdown text={question.prompt} />
        {question.type === 'mcq' ? <ul className="k-review-choices">{question.choices.map((choice, choiceIndex) => <li key={choiceIndex} className={`${choiceIndex === question.answer ? 'answer' : ''} ${choiceIndex === question.response && choiceIndex !== question.answer ? 'picked' : ''}`}>{String.fromCharCode(65 + choiceIndex)}. {choice}{choiceIndex === question.response ? ' — your answer' : ''}{choiceIndex === question.answer ? ' ✓' : ''}</li>)}{question.response === undefined && <li className="picked">No answer given</li>}</ul>
          : <div className="k-short-review"><p><strong>Your answer:</strong> {question.response || 'No answer given'}</p><p><strong>Model answer:</strong> {question.modelAnswer}</p>{question.feedback && <p><strong>Feedback:</strong> {question.feedback}</p>}</div>}
        {state !== 'correct' && <div className="k-explanation"><strong>Why</strong><Markdown text={question.explanation} />{question.misconception && <p><strong>Likely misconception:</strong> {question.misconception}</p>}</div>}
        {state !== 'correct' && <button type="button" className="k-ghost-button" onClick={() => navigate('topic', question.topicKey)}>Study this topic again</button>}
      </li>
    })}</ol>
  </div>
}

export function TestFlow({ scope, compact = false, onDone }) {
  const { learning, update, topics, analysis } = useLearning()
  const [phase, setPhase] = useState('setup')
  const [test, setTest] = useState(null)
  const [attempt, setAttempt] = useState(null)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const validKeys = scope.keys.filter((key) => findTopic(topics, key))

  async function start(options) {
    setPhase('generating'); setError(''); setNote('')
    try {
      const priority = [...validKeys].sort((left, right) => {
        const a = analysis.topics[left]; const b = analysis.topics[right]
        return (a?.unique ? a.accuracy : -1) - (b?.unique ? b.accuracy : -1)
      })
      const plan = distribute(validKeys, options.count, priority)
      const perTopicLimit = Math.floor(22000 / plan.length)
      const enriched = await Promise.all(plan.map(async ({ key, count }) => {
        const topic = findTopic(topics, key)
        const { context, sourceType } = await buildTopicContext(topic, { links: learning.links, topics }, Math.max(1500, perTopicLimit))
        const focusConcepts = options.focusWeak ? (analysis.topics[key]?.concepts || []).filter(({ status }) => status === 'weak').map(({ concept }) => concept) : []
        return { key, count, title: topic.title, context, sourceType, focusConcepts }
      }))
      const avoid = learning.attempts.flatMap(({ questions }) => questions).filter(({ topicKey }) => validKeys.includes(topicKey)).slice(-40).map(({ prompt }) => prompt)
      const payload = { difficulty: options.difficulty, types: options.types, avoid }
      let result = await callAi('questions', { ...payload, plan: enriched })
      let questions = result.questions
      const missing = enriched.map((item) => ({ ...item, count: item.count - (result.perTopic[item.key] || 0) })).filter(({ count }) => count > 0)
      if (missing.length) {
        try {
          const extra = await callAi('questions', { ...payload, plan: missing, avoid: [...avoid, ...questions.map(({ prompt }) => prompt)] })
          const hashes = new Set(questions.map(({ hash }) => hash))
          questions = [...questions, ...extra.questions.filter(({ hash }) => !hashes.has(hash))]
        } catch { /* keep the valid questions we already have */ }
      }
      if (questions.length < options.count) setNote(`The AI produced ${questions.length} valid questions out of ${options.count} requested. Invalid or duplicate questions were removed rather than shown.`)
      const order = enriched.map(({ key }) => key)
      questions.sort((a, b) => order.indexOf(a.topicKey) - order.indexOf(b.topicKey))
      setTest({ questions, ...options, startedAt: new Date().toISOString(), endsAt: options.timer ? Date.now() + options.timer * 60000 : null })
      setPhase('running')
    } catch (requestError) {
      setError(requestError.message)
      setPhase('setup')
    }
  }

  async function submit(responses) {
    setPhase('grading')
    const graded = []
    let ungraded = 0
    for (const [index, question] of test.questions.entries()) {
      const response = responses[index]
      if (question.type === 'mcq') {
        graded.push({ ...question, response, score: response === question.answer ? 1 : 0 })
        continue
      }
      try {
        const grade = await callAi('grade', { question: question.prompt, modelAnswer: question.modelAnswer, response: response || '' })
        graded.push({ ...question, response: response || '', score: grade.score, feedback: grade.feedback, misconception: grade.misconception })
      } catch (gradeError) {
        ungraded += 1
        graded.push({ ...question, response: response || '', score: null, feedback: `Could not be graded: ${gradeError.message}` })
      }
    }
    const scored = graded.filter(({ score }) => Number.isFinite(score))
    const submittedAt = new Date().toISOString()
    const record = { id: newId('attempt'), scope: { type: scope.type, keys: validKeys, label: scope.label }, difficulty: test.difficulty, timed: test.timer > 0, timeLimitSec: test.timer * 60, startedAt: test.startedAt, submittedAt, durationSec: Math.round((Date.parse(submittedAt) - Date.parse(test.startedAt)) / 1000), questions: graded, score: scored.reduce((sum, { score }) => sum + score, 0), total: scored.length, ungraded }
    update((state) => recordAttempt(state, record))
    setAttempt(record)
    setPhase('result')
  }

  if (!validKeys.length) return <ErrorNote message="This test has no topics that still exist." />
  return <AiGate compact={compact}>
    {phase === 'setup' && <><TestSetup scope={scope} onStart={start} compact={compact} /><ErrorNote message={error} /></>}
    {phase === 'generating' && <Loading label="Generating and validating questions from your topic material…" />}
    {phase === 'running' && test && <>{note && <p className="k-note">{note}</p>}<TestRunner test={test} onSubmit={submit} /></>}
    {phase === 'grading' && <Loading label="Evaluating your answers…" />}
    {phase === 'result' && attempt && <TestResult attempt={attempt} onRetake={() => { setPhase('setup'); setAttempt(null) }} onDone={onDone} />}
  </AiGate>
}

export function AttemptHistory({ limit = 20 }) {
  const { learning } = useLearning()
  const attempts = [...learning.attempts].sort((a, b) => b.submittedAt.localeCompare(a.submittedAt)).slice(0, limit)
  if (!attempts.length) return <p className="k-help">Your test history will appear here after your first test.</p>
  return <table className="k-table"><thead><tr><th>Test</th><th>Type</th><th>Difficulty</th><th>Score</th><th>Date</th></tr></thead><tbody>{attempts.map((attempt) => <tr key={attempt.id}><td>{attempt.scope.label}</td><td>{attempt.scope.type}</td><td>{attempt.difficulty}</td><td>{attempt.total ? `${Math.round(attempt.score / attempt.total * 100)}% (${attempt.score}/${attempt.total})` : '—'}</td><td>{new Date(attempt.submittedAt).toLocaleDateString()}</td></tr>)}</tbody></table>
}

export { StatusPill }
