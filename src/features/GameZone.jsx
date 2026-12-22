import { useMemo, useState } from 'react'
import { callAi } from '../lib/aiClient.js'
import { idbGet, idbSet } from '../lib/idb.js'
import { dayKey, gameXpFor, newId, recordGameAttempt, XP_RULES, xpTotal } from '../lib/learningStore.js'
import { buildTopicContext, findTopic } from '../lib/topicRegistry.js'
import { validateGame } from '../shared/aiContracts.js'
import { AiGate, Empty, ErrorNote, Icon, Loading, PageHeader, SourceBadge, StatusPill, formatDate, useLearning } from './shared.jsx'
import { GAME_COMPONENTS, GAME_INFO } from './games.jsx'

const FILTERS = [['recommended', 'Recommended'], ['plan', 'My study plan'], ['university', 'University subjects'], ['document', 'External learning'], ['completed', 'Completed topics'], ['revision', 'Revision required']]

// Priority: currently studying → recently completed → weak → scheduled revision.
export function rankGameTopics({ topics, learning, analysis }, now = Date.now()) {
  const planKeys = new Set(learning.planner.tasks.filter((task) => task.topicKey && !task.done && Date.parse(`${task.date}T00:00:00`) - now < 7 * 86400000).map(({ topicKey }) => topicKey))
  const scored = []
  for (const topic of topics) {
    const state = learning.topicState[topic.key] || {}
    const stats = analysis.topics[topic.key]
    let score = 0
    const reasons = []
    if (state.lastOpenedAt && now - Date.parse(state.lastOpenedAt) < 5 * 86400000 && !state.studiedAt) { score += 40; reasons.push('Currently studying') }
    if (state.studiedAt && now - Date.parse(state.studiedAt) < 10 * 86400000) { score += 30; reasons.push('Recently completed') }
    if (stats?.status === 'needs-attention' || stats?.game?.struggling || stats?.concepts?.some(({ status }) => status === 'weak')) { score += 25; reasons.push('Marked weak in My Performance') }
    if (planKeys.has(topic.key)) { score += 20; reasons.push('In your study plan') }
    if (score) scored.push({ topic, score, reasons })
  }
  return scored.sort((left, right) => right.score - left.score)
}

function TopicPicker() {
  const ctx = useLearning()
  const { topics, learning, analysis, navigate } = ctx
  const [filter, setFilter] = useState('recommended')
  const ranked = useMemo(() => rankGameTopics(ctx), [ctx])
  const planKeys = new Set(learning.planner.tasks.filter((task) => task.topicKey && !task.done).map(({ topicKey }) => topicKey))
  const list = filter === 'recommended' ? ranked.map(({ topic, reasons }) => ({ topic, reasons }))
    : topics.filter((topic) => {
      const stats = analysis.topics[topic.key]
      if (filter === 'plan') return planKeys.has(topic.key)
      if (filter === 'university' || filter === 'document') return topic.source === filter
      if (filter === 'completed') return Boolean(learning.topicState[topic.key]?.studiedAt)
      if (filter === 'revision') return stats?.status === 'needs-attention' || stats?.game?.struggling || learning.planner.tasks.some((task) => task.topicKey === topic.key && task.type === 'revise' && !task.done)
      return false
    }).map((topic) => ({ topic, reasons: [] }))
  const daily = ranked[0]?.topic
  return <>
    {daily && <section className="g-daily"><div><p className="eyebrow">TODAY'S CHALLENGE · {dayKey()}</p><h2>Beat the Clock: {daily.title}</h2><p>{ranked[0].reasons.join(' · ')}</p></div><button type="button" className="primary-button" onClick={() => navigate('zone', daily.key, 'clock')}>Play daily challenge</button></section>}
    <div className="k-filter-row" role="tablist" aria-label="Topic filters">{FILTERS.map(([id, label]) => <button type="button" role="tab" aria-selected={filter === id} key={id} className={filter === id ? 'active' : ''} onClick={() => setFilter(id)}>{label}</button>)}</div>
    {list.length ? <div className="g-topic-grid">{list.slice(0, 60).map(({ topic, reasons }) => {
      const game = analysis.topics[topic.key]?.game
      return <button type="button" key={topic.key} className="g-topic-card" onClick={() => navigate('zone', topic.key)}><SourceBadge source={topic.source} /><strong>{topic.title}</strong><small>{topic.groupLabel}</small>{reasons.length > 0 && <small className="g-reason">{reasons.join(' · ')}</small>}<small>{game ? `${game.attempts} games · ${Math.round(game.accuracy * 100)}% accuracy` : 'Not played yet'}</small></button>
    })}</div> : <Empty title={filter === 'recommended' ? 'No recommended topics yet.' : 'No topics match this filter.'}>{filter === 'recommended' ? 'Games follow what you study. Open a topic in My University or Learning Studio, mark it as studied, or take a test, and its games will appear here.' : 'Try another filter.'}</Empty>}
  </>
}

function TopicGames({ topic, initialGame }) {
  const { learning, update, topics, analysis, navigate } = useLearning()
  const [active, setActive] = useState(initialGame || null)
  const [content, setContent] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)
  const [round, setRound] = useState(0)
  const stats = analysis.topics[topic.key]
  const history = learning.gameAttempts.filter(({ topicKey }) => topicKey === topic.key).sort((a, b) => b.finishedAt.localeCompare(a.finishedAt))
  const weakConcepts = (stats?.concepts || []).filter(({ status }) => status === 'weak').map(({ concept }) => concept)
  async function load(type, fresh = false) {
    setActive(type); setResult(null); setError(''); setContent(null)
    const cacheKey = `gen:${topic.key}:game:${type}`
    if (!fresh) {
      const saved = await idbGet(cacheKey).catch(() => null)
      const valid = saved && validateGame(type, saved.game)
      if (valid) { setContent({ ...saved, game: valid }); setRound((value) => value + 1); return }
    }
    setBusy(true)
    try {
      const { context, sourceType } = await buildTopicContext(topic, { links: learning.links, topics })
      const response = await callAi('game', { gameType: type, topic: topic.title, context, sourceType, focusConcepts: weakConcepts })
      const saved = { game: response.game, generatedAt: new Date().toISOString() }
      await idbSet(cacheKey, saved).catch(() => {})
      setContent(saved)
      setRound((value) => value + 1)
    } catch (requestError) { setError(requestError.message) } finally { setBusy(false) }
  }
  function finish({ items, score, maxScore, extra }) {
    const attempt = { id: newId('game'), gameType: active, gameLabel: GAME_INFO[active].label, topicKey: topic.key, startedAt: new Date().toISOString(), finishedAt: new Date().toISOString(), items, score, maxScore, accuracy: items.length ? items.filter(({ correct }) => correct).length / items.length : 0, contentGeneratedAt: content.generatedAt }
    const awarded = gameXpFor(learning, attempt)
    update((state) => recordGameAttempt(state, attempt))
    const best = Math.max(0, ...history.filter(({ gameType }) => gameType === active).map((item) => item.score))
    setResult({ ...attempt, extra, best, awarded })
  }
  const Game = active && GAME_COMPONENTS[active]
  return <div className="page-content k-page">
    <button type="button" className="back-button" onClick={() => (active ? (setActive(null), setResult(null)) : navigate('zone'))}><Icon name="back" size={16} /> {active ? 'Choose another game' : 'Game Zone'}</button>
    <PageHeader eyebrow={`GAME ZONE · ${topic.source === 'document' ? 'EXTERNAL LEARNING' : topic.subjectTitle?.toUpperCase()}`} title={topic.title} description={`Every challenge below is generated from this topic's ${topic.source === 'document' ? 'document pages' : 'syllabus material'} and validated before you play.${weakConcepts.length ? ` Extra focus on your weak concepts: ${weakConcepts.join(', ')}.` : ''}`} actions={<button type="button" className="secondary-button" onClick={() => navigate('topic', topic.key)}>Study this topic</button>} />
    {!active ? <>
      <div className="g-game-grid">{Object.entries(GAME_INFO).map(([id, info]) => { const played = history.filter(({ gameType }) => gameType === id); const best = played.length ? Math.max(...played.map(({ score }) => score)) : null; return <button type="button" key={id} className={`g-game-card g-${id}`} onClick={() => load(id)}><strong>{info.label}</strong><span>{info.blurb}</span><small>{played.length ? `Played ${played.length}× · best ${best}` : 'Not played yet'}</small></button> })}</div>
      <section className="k-panel"><h2>Your games on this topic</h2>{history.length ? <table className="k-table"><thead><tr><th>Game</th><th>Accuracy</th><th>Score</th><th>XP</th><th>When</th></tr></thead><tbody>{history.slice(0, 12).map((item) => <tr key={item.id}><td>{item.gameLabel}</td><td>{Math.round(item.accuracy * 100)}%</td><td>{item.score}/{item.maxScore}</td><td>+{item.xpAwarded || 0}</td><td>{formatDate(item.finishedAt, true)}</td></tr>)}</tbody></table> : <p className="k-help">No games played yet on this topic.</p>}<p className="k-help">Game results are a separate learning signal. They feed My Performance but never mark a topic as mastered on their own.</p></section>
    </> : <AiGate>
      {busy && <Loading label={`Building ${GAME_INFO[active].label} from “${topic.title}”…`} />}
      <ErrorNote message={error} onRetry={() => load(active, true)} />
      {content && !busy && <section className="k-panel g-stage"><div className="g-stage-head"><h2>{GAME_INFO[active].label}</h2><button type="button" className="k-ghost-button" onClick={() => load(active, true)} disabled={busy}><Icon name="refresh" size={14} />New challenge set</button></div>
        <Game key={`${active}-${round}`} game={content.game} onFinish={finish} />
        {result && <div className="g-result"><h3>{Math.round(result.accuracy * 100)}% accuracy · score {result.score}{result.extra ? ` · ${result.extra}` : ''}</h3><p>{result.score > result.best && result.best > 0 ? 'New personal best! ' : ''}{`+${result.awarded} XP. `}{result.accuracy < XP_RULES.gameMinAccuracy ? `No XP this round: XP needs at least ${XP_RULES.gameMinAccuracy * 100}% accuracy so guessing is not rewarded.` : `XP is earned per correct answer, up to ${XP_RULES.gameDailyCapPerTopic} XP per topic per day.`}</p>
          {result.accuracy < 0.6 && <p>Some concepts need work: {[...new Set(result.items.filter(({ correct }) => !correct).map(({ concept }) => concept))].join(', ')}. Revisit the explanation, then take a short topic test to check properly.</p>}
          <div className="k-row-actions"><button type="button" className="primary-button" onClick={() => { setResult(null); setRound((value) => value + 1) }}>Play again</button><button type="button" className="secondary-button" onClick={() => navigate('topic', topic.key, 'explain')}>Revisit explanation</button><button type="button" className="secondary-button" onClick={() => navigate('practice', 'topic', topic.key)}>Take topic test</button></div></div>}
      </section>}
    </AiGate>}
    {stats && <p className="k-help">Formal test status for this topic: <StatusPill status={stats.status} /></p>}
  </div>
}

export default function GameZone({ topicKey, gameType }) {
  const { topics, learning, navigate, hasClassic } = useLearning()
  const topic = topicKey ? findTopic(topics, topicKey) : null
  if (topic) return <TopicGames key={`${topic.key}-${gameType || ''}`} topic={topic} initialGame={gameType && GAME_INFO[gameType] ? gameType : null} />
  const gameXp = learning.xp.filter(({ sourceType }) => sourceType === 'game').reduce((sum, { amount }) => sum + amount, 0)
  const days = new Set(learning.gameAttempts.map(({ finishedAt }) => dayKey(finishedAt)))
  let streak = 0
  for (let offset = 0; days.has(dayKey(Date.now() - offset * 86400000)); offset += 1) streak += 1
  return <div className="page-content k-page">
    <PageHeader eyebrow="GAME ZONE" title="Play, learn & master" description="Games are generated from the topics you are actually studying: your syllabus topics and your own documents. No random quizzes about unrelated subjects." actions={hasClassic && <button type="button" className="secondary-button" onClick={() => navigate('games')}>Classic Syllabus Quest</button>} />
    {topicKey && <ErrorNote message="That topic no longer exists." />}
    <section className="k-stat-grid compact"><article><small>GAMES PLAYED</small><strong>{learning.gameAttempts.length}</strong></article><article><small>GAME XP</small><strong>{gameXp}</strong><span>of {xpTotal(learning)} learning XP</span></article><article><small>PLAY STREAK</small><strong>{streak} day{streak === 1 ? '' : 's'}</strong></article></section>
    <TopicPicker />
  </div>
}
