import { useState } from 'react'
import { AttemptHistory, TestFlow } from './Assessment.jsx'
import { Empty, Icon, PageHeader, useLearning } from './shared.jsx'

function scopeFromArgs(kind, id, { subjects, topics }) {
  const uni = topics.filter(({ source }) => source === 'university')
  if (kind === 'topic') { const topic = topics.find(({ key }) => key === id); return topic ? { type: 'topic', keys: [topic.key], label: topic.title } : null }
  if (kind === 'unit') { const unitTopics = uni.filter(({ unitId }) => unitId === id); return unitTopics.length ? { type: 'unit', keys: unitTopics.map(({ key }) => key), label: `${unitTopics[0].subjectTitle} · Unit ${unitTopics[0].unitNumber}: ${unitTopics[0].unitTitle}` } : null }
  if (kind === 'subject') { const subject = subjects.find((item) => item.id === id); const keys = uni.filter(({ subjectId }) => subjectId === id).map(({ key }) => key); return subject && keys.length ? { type: 'subject', keys, label: `${subject.courseTitle || subject.title} · full subject` } : null }
  if (kind === 'chapter') { const [docId, chapterId] = (id || '').split('|'); const chapterTopics = topics.filter((topic) => topic.docId === docId && topic.chapterId === chapterId); return chapterTopics.length ? { type: 'chapter', keys: chapterTopics.map(({ key }) => key), label: `${chapterTopics[0].docTitle} · ${chapterTopics[0].chapterTitle}` } : null }
  if (kind === 'mock') return uni.length ? { type: 'mock', keys: uni.map(({ key }) => key), label: 'Full-syllabus mock exam' } : null
  return null
}

function CustomBuilder({ onStart }) {
  const { topics, subjects, learning } = useLearning()
  const [selected, setSelected] = useState([])
  const [filter, setFilter] = useState('')
  const groups = new Map()
  for (const topic of topics) {
    if (filter && !`${topic.title} ${topic.groupLabel}`.toLowerCase().includes(filter.toLowerCase())) continue
    groups.set(topic.groupLabel, [...(groups.get(topic.groupLabel) || []), topic])
  }
  const toggle = (key) => setSelected((current) => (current.includes(key) ? current.filter((item) => item !== key) : [...current, key]))
  return <section className="k-panel">
    <h2>Custom test</h2>
    <p className="k-help">Pick any mix of syllabus topics and topics from your documents.</p>
    <div className="k-inline-form"><label className="sr-only" htmlFor="custom-filter">Filter topics</label><input id="custom-filter" placeholder="Filter topics…" value={filter} onChange={(event) => setFilter(event.target.value)} /><button type="button" className="primary-button" disabled={!selected.length} onClick={() => onStart({ type: 'custom', keys: selected, label: `Custom test · ${selected.length} topic${selected.length === 1 ? '' : 's'}` })}>Set up test ({selected.length})</button></div>
    {!topics.length ? <Empty title="No topics yet.">{subjects.length ? '' : 'Set up your profile or '}upload a document in Learning Studio.</Empty> : <div className="k-picker">{[...groups.entries()].map(([group, items]) => <fieldset key={group}><legend>{group}</legend>{items.map((topic) => <label key={topic.key} className="k-check"><input type="checkbox" checked={selected.includes(topic.key)} onChange={() => toggle(topic.key)} />{topic.title}{learning.topicState[topic.key]?.studiedAt ? <small> · studied</small> : null}</label>)}</fieldset>)}</div>}
  </section>
}

export default function PracticeExams({ kind, id }) {
  const ctx = useLearning()
  const { subjects, navigate, learning } = ctx
  const [custom, setCustom] = useState(null)
  const scope = custom || (kind ? scopeFromArgs(kind, id, ctx) : null)
  if (scope) return <div className="page-content k-page">
    <button type="button" className="back-button" onClick={() => { setCustom(null); navigate('practice') }}><Icon name="back" size={16} /> Practice & Exams</button>
    <PageHeader eyebrow={`PRACTICE & EXAMS · ${scope.type.toUpperCase()} TEST`} title={scope.label} description={`${scope.keys.length} topic${scope.keys.length === 1 ? '' : 's'} in scope. Questions are generated from each topic's material and validated before you see them.`} />
    <section className="k-panel"><TestFlow key={`${scope.type}-${scope.keys.join(',')}`} scope={scope} onDone={() => { setCustom(null); navigate('practice') }} /></section>
  </div>
  if (kind) return <div className="page-content k-page"><Empty title="That test scope no longer exists." action={<button type="button" className="secondary-button" onClick={() => navigate('practice')}>Back</button>} /></div>
  const docChapters = learning.documents.flatMap((doc) => doc.outline.chapters.map((chapter) => ({ doc, chapter })))
  return <div className="page-content k-page">
    <PageHeader eyebrow="PRACTICE & EXAMS" title="Test your real understanding" description="Topic, unit, subject, chapter, custom and full mock tests. Every attempt is saved and feeds My Performance. Nothing is compulsory." />
    <div className="k-test-types">
      <article className="k-panel"><h2>Unit and subject tests</h2>{subjects.length ? <ul className="k-scope-list">{subjects.map((subject) => <li key={subject.id}><div><strong>{subject.courseTitle || subject.title}</strong><small>{subject.courseCode}</small></div><div className="k-scope-actions">{subject.units.map((unit, index) => <button type="button" key={unit.id} className="k-chip" onClick={() => navigate('practice', 'unit', unit.id)} title={unit.title}>Unit {index + 1}</button>)}<button type="button" className="k-chip strong" onClick={() => navigate('practice', 'subject', subject.id)}>Whole subject</button></div></li>)}</ul> : <p className="k-help">No syllabus configured for your profile.</p>}{subjects.length > 0 && <button type="button" className="primary-button" onClick={() => navigate('practice', 'mock')}>Full-syllabus mock exam</button>}</article>
      <article className="k-panel"><h2>Document chapter tests</h2>{docChapters.length ? <ul className="k-scope-list">{docChapters.slice(0, 40).map(({ doc, chapter }) => <li key={`${doc.id}${chapter.id}`}><div><strong>{chapter.title}</strong><small>{doc.title}</small></div><button type="button" className="k-chip" onClick={() => navigate('practice', 'chapter', `${doc.id}|${chapter.id}`)}>Chapter test</button></li>)}</ul> : <p className="k-help">Upload a document in Learning Studio to test yourself on its chapters.</p>}<p className="k-help">For a single topic, open it and choose “Practice & test”.</p></article>
    </div>
    <CustomBuilder onStart={setCustom} />
    <section className="k-panel"><h2>Test history</h2><AttemptHistory /></section>
  </div>
}
