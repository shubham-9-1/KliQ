import { useEffect, useMemo, useState } from 'react'
import { callAi } from '../lib/aiClient.js'
import { idbGet, idbSet } from '../lib/idb.js'
import { addTask, dayKey } from '../lib/learningStore.js'
import Markdown from '../lib/Markdown.jsx'
import { recommendations, reportPayload, rollup, RULES, STATUS_LABELS } from '../lib/performance.js'
import { AiGate, Bar, Empty, ErrorNote, Icon, Loading, PageHeader, Percent, SourceBadge, StatusPill, formatDate, useLearning } from './shared.jsx'

export function RecommendationList({ limit = 12 }) {
  const { analysis, learning, topics, navigate, update } = useLearning()
  const [scheduled, setScheduled] = useState([])
  const items = useMemo(() => recommendations(analysis, learning, topics).slice(0, limit), [analysis, learning, topics, limit])
  if (!items.length) return <p className="k-help">No recommendations yet. They appear once you mark topics as studied or take tests — KliQ never guesses weaknesses without data.</p>
  function schedule(item) {
    update((state) => addTask(addTask(state, { date: dayKey(Date.now() + 86400000), title: `Revise: ${topics.find(({ key }) => key === item.topicKey)?.title}`, topicKey: item.topicKey, type: 'revise', source: 'recommendation', reason: item.evidence }), { date: dayKey(Date.now() + 3 * 86400000), title: `Retest: ${topics.find(({ key }) => key === item.topicKey)?.title}`, topicKey: item.topicKey, type: 'retest', source: 'recommendation', reason: 'Measure whether revision improved your score.' }))
    setScheduled((current) => [...current, item.id])
  }
  return <ul className="k-recs">{items.map((item) => <li key={item.id} className={`k-rec k-rec-${item.type}`}>
    <div><strong>{item.title}</strong><p className="k-help">Why: {item.evidence}</p>{item.concepts?.length > 0 && <p className="k-help">Concepts: {item.concepts.join(', ')}</p>}</div>
    <div className="k-rec-actions">
      {item.actions.includes('simpler') && <button type="button" className="k-chip" onClick={() => navigate('topic', item.topicKey, 'explain')}>Simpler explanation</button>}
      {item.actions.includes('examples') && <button type="button" className="k-chip" onClick={() => navigate('topic', item.topicKey, 'teacher')}>Ask the teacher</button>}
      {(item.actions.includes('practice') || item.actions.includes('retest')) && <button type="button" className="k-chip" onClick={() => navigate('practice', 'topic', item.topicKey)}>{item.type === 'assess' ? 'Take a short test' : 'Targeted practice'}</button>}
      {item.actions.includes('hard-practice') && <button type="button" className="k-chip" onClick={() => navigate('practice', 'topic', item.topicKey)}>Hard questions</button>}
      {item.actions.includes('schedule') && <button type="button" className="k-chip" disabled={scheduled.includes(item.id)} onClick={() => schedule(item)}>{scheduled.includes(item.id) ? 'Scheduled' : 'Schedule revision + retest'}</button>}
      {item.actions.includes('review') && <button type="button" className="k-chip" onClick={() => navigate('planner')}>Review cards</button>}
      {item.topicKey && <button type="button" className="k-chip" onClick={() => navigate('zone', item.topicKey)}>Topic games</button>}
    </div>
  </li>)}</ul>
}

function AiReport() {
  const { analysis, topics, learning } = useLearning()
  const [report, setReport] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { idbGet('report:latest').then((saved) => saved && setReport(saved)).catch(() => {}) }, [])
  const payload = reportPayload(analysis, topics)
  const hasData = payload.topics.length > 0
  async function generate() {
    setBusy(true); setError('')
    try {
      const result = await callAi('report', { stats: payload, language: learning.settings.language })
      const saved = { text: result.text, at: new Date().toISOString(), basedOn: { tests: learning.attempts.length, games: learning.gameAttempts.length } }
      setReport(saved)
      idbSet('report:latest', saved).catch(() => {})
    } catch (requestError) { setError(requestError.message) } finally { setBusy(false) }
  }
  if (!hasData) return <p className="k-help">The improvement report needs assessment data. Take at least one test first.</p>
  const stale = report && report.basedOn.tests !== learning.attempts.length
  return <AiGate compact>
    {report && <><p className="k-help">Written {formatDate(report.at, true)} from {report.basedOn.tests} test{report.basedOn.tests === 1 ? '' : 's'} and {report.basedOn.games} game{report.basedOn.games === 1 ? '' : 's'}.{stale ? ' You have new results since then.' : ''}</p><article className="k-reading"><Markdown text={report.text} /></article></>}
    <div className="k-row-actions"><button type="button" className="primary-button" onClick={generate} disabled={busy}>{busy ? 'Writing your report…' : report ? 'Update report' : 'Generate my improvement report'}</button><details className="k-data-details"><summary>See the exact data the report uses</summary><pre>{JSON.stringify(payload, null, 2)}</pre></details></div>
    {busy && <Loading label="Analysing your results…" />}
    <ErrorNote message={error} onRetry={generate} />
  </AiGate>
}

function TrendChart({ attempts }) {
  if (attempts.length < 2) return <p className="k-help">Take at least two tests to see a trend.</p>
  return <div className="k-trend" role="img" aria-label={`Recent test accuracy: ${attempts.map(({ accuracy }) => `${Math.round(accuracy * 100)}%`).join(', ')}`}>{attempts.map((attempt) => <div key={attempt.id} className="k-trend-col" title={`${attempt.label}: ${Math.round(attempt.accuracy * 100)}%`}><span style={{ height: `${Math.max(4, attempt.accuracy * 100)}%` }} /><small>{Math.round(attempt.accuracy * 100)}</small></div>)}</div>
}

function TopicTable({ keys }) {
  const { analysis, topics, navigate } = useLearning()
  const rows = keys.map((key) => ({ topic: topics.find((item) => item.key === key), stats: analysis.topics[key] })).filter(({ topic, stats }) => topic && stats)
  if (!rows.length) return <p className="k-help">No topic in this group has activity yet.</p>
  return <div className="k-table-wrap"><table className="k-table"><thead><tr><th>Topic</th><th>Status</th><th>Tests</th><th>Accuracy</th><th>Correct / wrong</th><th>Hardest level handled</th><th>Trend</th><th>Last attempt</th><th>Games (separate)</th></tr></thead><tbody>{rows.map(({ topic, stats }) => <tr key={topic.key}>
    <td><button type="button" className="k-link-button" onClick={() => navigate('topic', topic.key)}>{topic.title}</button></td>
    <td><StatusPill status={stats.status} /></td>
    <td>{stats.attempts}</td>
    <td><Percent value={stats.unique ? stats.accuracy : null} /></td>
    <td>{stats.correct} / {stats.incorrect}</td>
    <td>{stats.difficultyHandled || '—'}</td>
    <td>{stats.trend.length >= 2 ? `${Math.round(stats.trend[0].accuracy * 100)}% → ${Math.round(stats.trend.at(-1).accuracy * 100)}%` : '—'}{stats.revisionEffect ? <small className="k-block">After revision: {stats.revisionEffect.change >= 0 ? '+' : ''}{Math.round(stats.revisionEffect.change * 100)} pts</small> : null}</td>
    <td>{stats.lastAttemptAt ? formatDate(stats.lastAttemptAt) : '—'}</td>
    <td>{stats.game ? `${Math.round(stats.game.accuracy * 100)}% · ${stats.game.attempts} played` : '—'}</td>
  </tr>)}</tbody></table></div>
}

export default function MyPerformance() {
  const { analysis, subjects, topics, learning, navigate } = useLearning()
  const [openSubject, setOpenSubject] = useState(null)
  const { overview } = analysis
  const uni = topics.filter(({ source }) => source === 'university')
  const docTopics = topics.filter(({ source }) => source === 'document')
  const conceptGaps = analysis.weakConcepts
  const noData = !overview.testsAttempted && !overview.gamesPlayed
  return <div className="page-content k-page">
    <PageHeader eyebrow="MY PERFORMANCE · LEARNING INTELLIGENCE" title="Where you stand, and what to do next" description="Built only from your saved tests and games. Opening a topic never counts as understanding, and one easy question never makes a topic “strong”." />
    <section className="k-stat-grid" aria-label="Learning overview">
      <article><small>TOPICS STUDIED</small><strong>{overview.topicsStudied}</strong><span>{overview.topicsOpened} opened</span></article>
      <article><small>TOPICS TESTED</small><strong>{overview.topicsAssessed}</strong><span>{overview.topicsStrong} strong</span></article>
      <article><small>NEED REVISION</small><strong>{overview.topicsNeedRevision}</strong><span>from tests and game signals</span></article>
      <article><small>TESTS ATTEMPTED</small><strong>{overview.testsAttempted}</strong><span>{overview.gamesPlayed} games played</span></article>
      <article><small>AVERAGE ACCURACY</small><strong><Percent value={overview.averageAccuracy} /></strong><span>difficulty-weighted, formal tests</span></article>
      <article><small>CONSISTENCY</small><strong>{overview.activeDaysLast14}/14</strong><span>active days, last two weeks</span></article>
    </section>
    {noData && <Empty title="No assessment data yet." action={<button type="button" className="primary-button" onClick={() => navigate('practice')}>Take your first test</button>}>Study a topic, then take a short test. Your analysis, weak concepts and recommendations will appear here.</Empty>}
    <div className="k-two-col">
      <section className="k-panel"><h2>Recommended next steps</h2><RecommendationList /></section>
      <section className="k-panel"><h2>Recent test trend</h2><TrendChart attempts={overview.recentAttempts} /><h3>Concept-level gaps</h3>{conceptGaps.length ? <ul className="k-mini-table">{conceptGaps.slice(0, 10).map((gap) => <li key={`${gap.topicKey}${gap.concept}`}><span>{gap.concept}<small className="k-block">{gap.topicTitle}</small></span><strong className="bad">{gap.correct}/{gap.answered}</strong></li>)}</ul> : <p className="k-help">No concept has been answered wrongly often enough to call it a gap (needs {RULES.conceptMinAnswers}+ answers below {RULES.weakAccuracy * 100}%).</p>}</section>
    </div>
    {subjects.length > 0 && <section className="k-panel"><h2>Subject-wise performance</h2><div className="k-table-wrap"><table className="k-table"><thead><tr><th>Subject</th><th>Accuracy</th><th>Status</th><th>Topics tested</th><th /></tr></thead><tbody>{subjects.map((subject) => {
      const keys = uni.filter(({ subjectId }) => subjectId === subject.id).map(({ key }) => key)
      const summary = rollup(analysis, keys)
      return <tr key={subject.id}><td>{subject.courseTitle || subject.title}</td><td><Percent value={summary.accuracy} /> <Bar value={summary.accuracy} /></td><td><StatusPill status={summary.status} /></td><td>{summary.assessedTopics}/{summary.totalTopics}</td><td><button type="button" className="k-ghost-button" onClick={() => setOpenSubject(openSubject === subject.id ? null : subject.id)}>{openSubject === subject.id ? 'Hide units' : 'Units & topics'}</button></td></tr>
    })}</tbody></table></div>
    {openSubject && (() => { const subject = subjects.find(({ id }) => id === openSubject); return <div className="k-drill">{subject.units.map((unit, index) => { const keys = uni.filter(({ unitId }) => unitId === unit.id).map(({ key }) => key); const summary = rollup(analysis, keys); return <div key={unit.id} className="k-drill-unit"><h3>Unit {index + 1}: {unit.title} <StatusPill status={summary.status} /> <span className="k-help"><Percent value={summary.accuracy} /></span></h3><TopicTable keys={keys} /></div> })}</div> })()}
    </section>}
    {learning.documents.length > 0 && <section className="k-panel"><h2>External learning performance <SourceBadge source="document" /></h2>{learning.documents.map((doc) => <div key={doc.id} className="k-drill-unit"><h3>{doc.title}</h3><TopicTable keys={docTopics.filter(({ docId }) => docId === doc.id).map(({ key }) => key)} /></div>)}</section>}
    <section className="k-panel"><h2>Personalised improvement report</h2><AiReport /></section>
    <section className="k-panel k-rules"><h2>How KliQ judges your understanding</h2><ul>
      <li><strong>{STATUS_LABELS.insufficient}</strong> until you answer at least {RULES.minUniqueForJudgement} different questions on a topic.</li>
      <li><strong>{STATUS_LABELS.strong}</strong> needs {Math.round(RULES.strongAccuracy * 100)}%+ weighted accuracy across {RULES.strongMinUnique}+ different questions, {RULES.strongMinAttempts}+ tests and {RULES.strongMinHarder}+ medium/hard questions.</li>
      <li><strong>{STATUS_LABELS['needs-attention']}</strong> below {Math.round(RULES.weakAccuracy * 100)}% weighted accuracy.</li>
      <li>Hard questions count double and medium 1.5× an easy one. A repeated identical question counts only {RULES.repeatWeight * 100}% so re-answering it cannot inflate your score.</li>
      <li>Game results are shown separately and only trigger a suggestion to take a real test. They never mark a topic as strong.</li>
    </ul></section>
  </div>
}

export { Icon }
