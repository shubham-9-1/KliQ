import { academicConfiguration, getAcademicYear, getBranch, getDepartment, getProgramme, getSemester } from '../academic.js'
import { dayKey, dueCards, xpTotal } from '../lib/learningStore.js'
import { rollup } from '../lib/performance.js'
import { findTopic } from '../lib/topicRegistry.js'
import { RecommendationList } from './MyPerformance.jsx'
import { Bar, Icon, Percent, SourceBadge, StatusPill, useLearning } from './shared.jsx'

export default function HomeDashboard({ legacyXp, onEditProfile, onReset }) {
  const { profile, learning, topics, analysis, subjects, navigate, health } = useLearning()
  const programme = getProgramme(profile.programmeId)
  const branch = getBranch(profile.branchId)
  const semester = getSemester(profile.programmeId, profile.semesterId)
  const department = getDepartment(profile.departmentId)
  const year = getAcademicYear(profile.programmeId, profile.academicYearId)
  const today = dayKey()
  const todaysTasks = learning.planner.tasks.filter((task) => task.date <= today && !task.done)
  const lastOpened = Object.entries(learning.topicState).filter(([, state]) => state.lastOpenedAt).sort((a, b) => b[1].lastOpenedAt.localeCompare(a[1].lastOpenedAt)).map(([key]) => findTopic(topics, key)).filter(Boolean).slice(0, 3)
  const uni = topics.filter(({ source }) => source === 'university')
  const exams = learning.planner.examDates.filter(({ date }) => date >= today).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3)
  const due = dueCards(learning).length
  const { overview } = analysis
  return <div className="page-content k-page k-home">
    <header className="k-home-hero">
      <div><p className="eyebrow">{academicConfiguration.university.name} · {programme?.code}{branch ? ` ${branch.code}` : ''} · {semester?.label}</p><h1>Welcome back, {profile.fullName.split(/\s+/)[0]}</h1><p>{department?.name} · {year?.label}. Study your syllabus, learn from your own material, and see exactly where you stand.</p></div>
      <div className="k-home-xp"><strong>{legacyXp + xpTotal(learning)}</strong><span>learning XP</span><small>Earned for correct answers, not clicks</small></div>
    </header>
    {health && (!health.reachable || !health.configured) && <div className="k-ai-banner warn compact"><strong>{!health.reachable ? 'The KliQ server is not running.' : 'AI is not configured.'}</strong><p>{!health.reachable ? 'Start KliQ with npm run dev to use AI features.' : 'Add an AI key to .env to unlock explanations, tests, games and reports. Syllabus browsing, planner and library work without it.'}</p></div>}
    <section className="k-stat-grid">
      <article><small>TOPICS STUDIED</small><strong>{overview.topicsStudied}</strong><span>of {uni.length} syllabus + {topics.length - uni.length} document topics</span></article>
      <article><small>TESTS TAKEN</small><strong>{overview.testsAttempted}</strong><span>avg <Percent value={overview.averageAccuracy} /></span></article>
      <article><small>NEED REVISION</small><strong>{overview.topicsNeedRevision}</strong><span>based on real results</span></article>
      <article><small>FLASHCARDS DUE</small><strong>{due}</strong><span>spaced repetition</span></article>
    </section>
    <div className="k-two-col">
      <section className="k-panel"><h2>Continue learning</h2>{lastOpened.length ? <ul className="k-continue">{lastOpened.map((topic) => <li key={topic.key}><button type="button" onClick={() => navigate('topic', topic.key)}><SourceBadge source={topic.source} /><strong>{topic.title}</strong><small>{topic.groupLabel}</small><Icon name="arrow" size={15} /></button></li>)}</ul> : <p className="k-help">Open a syllabus topic or upload a document to start.</p>}
        <div className="k-row-actions"><button type="button" className="primary-button" onClick={() => navigate('university')}>Open my syllabus</button><button type="button" className="secondary-button" onClick={() => navigate('studio')}>Upload a PDF</button></div></section>
      <section className="k-panel"><h2>Today</h2>{todaysTasks.length ? <ul className="k-mini-table">{todaysTasks.slice(0, 6).map((task) => <li key={task.id}><span>{task.title}{task.date < today ? <small className="k-block">overdue</small> : null}</span><button type="button" className="k-chip" onClick={() => navigate('planner')}>Plan</button></li>)}</ul> : <p className="k-help">Nothing planned for today. Let the planner build a week from your progress.</p>}
        {exams.length > 0 && <><h3>Upcoming exams</h3><ul className="k-mini-table">{exams.map((exam) => <li key={exam.id}><span>{subjects.find(({ id }) => id === exam.subjectId)?.courseTitle || 'General'} · {exam.label}</span><strong>{exam.date}</strong></li>)}</ul></>}
        <button type="button" className="secondary-button" onClick={() => navigate('planner')}>Open study planner</button></section>
    </div>
    <section className="k-panel"><h2>Recommended for you</h2><RecommendationList limit={4} /></section>
    {subjects.length > 0 && <section className="k-panel"><h2>Semester progress</h2><div className="k-table-wrap"><table className="k-table"><thead><tr><th>Subject</th><th>Studied</th><th>Tested accuracy</th><th>Status</th></tr></thead><tbody>{subjects.map((subject) => { const keys = uni.filter(({ subjectId }) => subjectId === subject.id).map(({ key }) => key); const studied = keys.filter((key) => learning.topicState[key]?.studiedAt).length; const summary = rollup(analysis, keys); return <tr key={subject.id}><td><button type="button" className="k-link-button" onClick={() => navigate('university', subject.id)}>{subject.courseTitle || subject.title}</button></td><td>{studied}/{keys.length} <Bar value={keys.length ? studied / keys.length : 0} tone="sage" /></td><td><Percent value={summary.accuracy} /></td><td><StatusPill status={summary.status} /></td></tr> })}</tbody></table></div></section>}
    {learning.documents.length > 0 && <section className="k-panel"><h2>Your learning studio</h2><ul className="k-continue">{learning.documents.slice(0, 4).map((doc) => <li key={doc.id}><button type="button" onClick={() => navigate('studio', doc.id)}><SourceBadge source="document" /><strong>{doc.title}</strong><small>{doc.pageCount} pages · {doc.outline.chapters.length} chapters</small><Icon name="arrow" size={15} /></button></li>)}</ul></section>}
    <footer className="academic-footer"><span>Profile details are self-entered and stored in this browser.</span><div><button type="button" className="reset-button" onClick={onEditProfile}>Edit student profile</button><button type="button" className="reset-button" onClick={onReset}>Reset progress</button></div></footer>
  </div>
}
