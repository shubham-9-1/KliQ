import { useMemo, useState } from 'react'
import { addExamDate, addTask, dayKey, removeExamDate, removeTask, toggleTask } from '../lib/learningStore.js'
import { recommendations } from '../lib/performance.js'
import { Empty, Icon, PageHeader, SourceBadge, useLearning } from './shared.jsx'

const TYPE_LABELS = { study: 'Study', revise: 'Revise', retest: 'Retest', test: 'Test', flashcards: 'Flashcards' }

// Deterministic weekly plan built from real progress data (no AI needed).
export function buildWeekPlan({ analysis, learning, topics, subjects }, startDate = new Date(), perDay = 3) {
  const days = Array.from({ length: 7 }, (_, index) => dayKey(new Date(startDate.getTime() + index * 86400000)))
  const tasks = []
  const recs = recommendations(analysis, learning, topics)
  const queue = []
  for (const rec of recs) {
    if (!rec.topicKey) continue
    const title = topics.find(({ key }) => key === rec.topicKey)?.title
    if (rec.type === 'revise' || rec.type === 'concepts') queue.push({ title: `Revise: ${title}`, topicKey: rec.topicKey, type: 'revise', reason: rec.evidence }, { title: `Retest: ${title}`, topicKey: rec.topicKey, type: 'retest', reason: 'Check that revision improved your score.', delay: 2 })
    else if (rec.type === 'assess' || rec.type === 'confirm') queue.push({ title: `Test: ${title}`, topicKey: rec.topicKey, type: 'test', reason: rec.evidence })
  }
  const examSubjects = [...learning.planner.examDates].filter(({ date }) => date >= days[0]).sort((a, b) => a.date.localeCompare(b.date)).map(({ subjectId }) => subjectId)
  const subjectOrder = [...new Set([...examSubjects, ...subjects.map(({ id }) => id)])]
  const fresh = subjectOrder.flatMap((subjectId) => topics.filter((topic) => topic.source === 'university' && topic.subjectId === subjectId && !learning.topicState[topic.key]?.studiedAt))
  const freshDocs = topics.filter((topic) => topic.source === 'document' && learning.topicState[topic.key]?.openedAt && !learning.topicState[topic.key]?.studiedAt)
  for (const topic of [...fresh.slice(0, 10), ...freshDocs.slice(0, 4)]) queue.push({ title: `Study: ${topic.title}`, topicKey: topic.key, type: 'study', reason: topic.source === 'university' ? (examSubjects.includes(topic.subjectId) ? 'Exam coming up for this subject.' : 'Next unstudied syllabus topic.') : 'You opened this document topic but have not finished it.' })
  const load = Object.fromEntries(days.map((day) => [day, learning.planner.tasks.filter((task) => task.date === day && !task.done).length]))
  for (const item of queue) {
    const earliest = item.delay ? days[Math.min(6, item.delay)] : days[0]
    const day = days.find((candidate) => candidate >= earliest && load[candidate] < perDay)
    if (!day) break
    load[day] += 1
    tasks.push({ date: day, title: item.title, topicKey: item.topicKey, type: item.type, source: 'recommendation', reason: item.reason })
  }
  if (Object.keys(learning.flashcards).length) for (const day of days) tasks.push({ date: day, title: 'Review due flashcards', topicKey: null, type: 'flashcards', source: 'recommendation', reason: 'Daily spaced-repetition review.' })
  return tasks
}

function TaskRow({ task }) {
  const { update, navigate, topics } = useLearning()
  const topic = task.topicKey ? topics.find(({ key }) => key === task.topicKey) : null
  function open() {
    if (task.type === 'flashcards') return navigate('library', 'cards')
    if (!topic) return
    if (task.type === 'retest' || task.type === 'test') return navigate('practice', 'topic', topic.key)
    return navigate('topic', topic.key, task.type === 'revise' ? 'revision' : 'explain')
  }
  return <li className={`k-task ${task.done ? 'done' : ''}`}>
    <label className="k-check"><input type="checkbox" checked={task.done} onChange={() => update((state) => toggleTask(state, task.id))} /><span className="sr-only">Mark done</span></label>
    <div><span className={`k-task-type t-${task.type}`}>{TYPE_LABELS[task.type] || task.type}</span><strong>{task.title}</strong>{topic && <SourceBadge source={topic.source} />}{task.reason && <small className="k-block">{task.reason}</small>}</div>
    <div className="k-task-actions">{(topic || task.type === 'flashcards') && <button type="button" className="k-chip" onClick={open}>Open</button>}<button type="button" className="k-icon-button" aria-label="Remove task" onClick={() => update((state) => removeTask(state, task.id))}><Icon name="trash" size={15} /></button></div>
  </li>
}

export default function StudyPlanner() {
  const ctx = useLearning()
  const { learning, update, topics, subjects } = ctx
  const [message, setMessage] = useState('')
  const [form, setForm] = useState({ title: '', topicKey: '', type: 'study', date: dayKey() })
  const [exam, setExam] = useState({ subjectId: subjects[0]?.id || '', label: 'Semester exam', date: '' })
  const today = dayKey()
  const tasks = useMemo(() => [...learning.planner.tasks].sort((a, b) => a.date.localeCompare(b.date)), [learning.planner.tasks])
  const overdue = tasks.filter((task) => task.date < today && !task.done)
  const upcoming = tasks.filter((task) => task.date >= today)
  const grouped = upcoming.reduce((map, task) => ({ ...map, [task.date]: [...(map[task.date] || []), task] }), {})
  const exams = [...learning.planner.examDates].sort((a, b) => a.date.localeCompare(b.date))
  function planWeek() {
    const planned = buildWeekPlan(ctx)
    update((state) => planned.reduce((next, task) => addTask(next, task), state))
    setMessage(planned.length ? `Added up to ${planned.length} tasks for the next 7 days from your progress, weak topics, exam dates and due flashcards. Existing duplicates were skipped.` : 'Nothing to plan yet: study a topic or take a test first.')
  }
  return <div className="page-content k-page">
    <PageHeader eyebrow="STUDY PLANNER" title="Your plan, built from your progress" description="Weak topics become revision and retest sessions, exams move their subjects forward, and flashcards come back when they are due." actions={<button type="button" className="primary-button" onClick={planWeek}>Plan my next 7 days</button>} />
    {message && <p className="k-note">{message}</p>}
    <div className="k-two-col">
      <section className="k-panel">
        <h2>Tasks</h2>
        {overdue.length > 0 && <><h3>Overdue</h3><ul className="k-task-list">{overdue.map((task) => <TaskRow key={task.id} task={task} />)}</ul></>}
        {Object.keys(grouped).length ? Object.entries(grouped).map(([date, items]) => <div key={date}><h3>{date === today ? 'Today' : new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}</h3><ul className="k-task-list">{items.map((task) => <TaskRow key={task.id} task={task} />)}</ul></div>) : !overdue.length && <Empty title="No tasks planned.">Use “Plan my next 7 days” or add a task below.</Empty>}
        <form className="k-add-task" onSubmit={(event) => { event.preventDefault(); const topic = topics.find(({ key }) => key === form.topicKey); update((state) => addTask(state, { ...form, title: form.title.trim() || `${TYPE_LABELS[form.type]}: ${topic?.title || 'study session'}`, topicKey: form.topicKey || null })); setForm({ ...form, title: '', topicKey: '' }) }}>
          <h3>Add a task</h3>
          <div className="k-field-grid">
            <label>Topic<select value={form.topicKey} onChange={(event) => setForm({ ...form, topicKey: event.target.value })}><option value="">No specific topic</option>{topics.map((topic) => <option key={topic.key} value={topic.key}>{topic.source === 'document' ? '📄 ' : ''}{topic.title.slice(0, 70)}</option>)}</select></label>
            <label>Type<select value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value })}>{Object.entries(TYPE_LABELS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
            <label>Date<input type="date" value={form.date} min={today} onChange={(event) => setForm({ ...form, date: event.target.value })} required /></label>
            <label>Note (optional)<input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} maxLength={160} placeholder="Task title" /></label>
          </div>
          <button type="submit" className="secondary-button" disabled={!form.topicKey && !form.title.trim()}>Add task</button>
        </form>
      </section>
      <section className="k-panel">
        <h2>Exam dates</h2>
        {exams.length ? <ul className="k-mini-table">{exams.map((item) => { const daysLeft = Math.ceil((Date.parse(`${item.date}T00:00:00`) - Date.parse(`${today}T00:00:00`)) / 86400000); return <li key={item.id}><span>{subjects.find(({ id }) => id === item.subjectId)?.courseTitle || 'General'} · {item.label}<small className="k-block">{item.date}</small></span><strong>{daysLeft < 0 ? 'done' : daysLeft === 0 ? 'today' : `${daysLeft} days`}</strong><button type="button" className="k-icon-button" aria-label="Remove exam" onClick={() => update((state) => removeExamDate(state, item.id))}><Icon name="trash" size={14} /></button></li> })}</ul> : <p className="k-help">Add your exam dates so the planner can prioritise those subjects.</p>}
        <form className="k-add-task" onSubmit={(event) => { event.preventDefault(); update((state) => addExamDate(state, exam)); setExam({ ...exam, date: '' }) }}>
          <div className="k-field-grid">
            <label>Subject<select value={exam.subjectId} onChange={(event) => setExam({ ...exam, subjectId: event.target.value })}><option value="">General</option>{subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.courseTitle || subject.title}</option>)}</select></label>
            <label>Exam<input value={exam.label} onChange={(event) => setExam({ ...exam, label: event.target.value })} maxLength={60} required /></label>
            <label>Date<input type="date" value={exam.date} onChange={(event) => setExam({ ...exam, date: event.target.value })} required /></label>
          </div>
          <button type="submit" className="secondary-button" disabled={!exam.date}>Add exam</button>
        </form>
      </section>
    </div>
  </div>
}
